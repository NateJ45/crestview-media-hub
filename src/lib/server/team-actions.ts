// Writes from the team area. Each one goes to the Sheet through callAction (the Sheet is the
// master); D1 only changes when the Sheet's "changed" ping brings the new copy back.
// Every function answers with a plain result the page can show, never throws.
import { cantAlert, sendLeaderAlert, type AlertEnv } from './leader-alerts.js';
import type { ActionResult, Choices, Person, Prefs, SlotKey } from '#lib/rota-types.js';
import { recordDeclines } from './declines.js';
import { slotTeam } from '#lib/rota-teams.js';
import { finishedToday } from '#lib/service-day.js';
import { jobsOf, longDate } from '#lib/team.js';
import { heldWordsOn } from '#lib/service-words.js';
import { callAction, type SheetEnv } from './sheet.js';
import { audit, getMeta, getService, listPeople } from './db.js';
import { hubSetDay, sheetAnswer } from './away-dates.js';

export type Outcome =
	{ ok: true; message: string } | { ok: false; message: string; current?: string };

/** Plain words for a refusal from the Sheet. */
export function refusalWords(r: Extract<ActionResult, { ok: false }>): string {
	switch (r.reason) {
		case 'stale':
			return 'Someone changed this, here is what it says now.';
		case 'not_found':
			return 'That is no longer on the rota.';
		case 'locked':
			return 'The rota is busy for a moment. Please try again.';
		case 'moved':
			return "The Creative rota is kept in the hub now, and the hub's switch for it is off, so nothing was changed. Ask an admin.";
		case 'unreachable':
			return "We couldn't reach the rota. Please try again in a minute.";
		case 'invalid':
			return `The rota did not accept that${r.message ? `: ${r.message}` : '.'}`;
		case 'forbidden':
			return r.message?.includes('fixture')
				? 'The rota is not connected here, so nothing was changed.'
				: 'The rota did not allow that change.';
		default:
			return 'Something went wrong. Nothing was changed.';
	}
}

/** What a row says about `rota` now, in words, for "here is what it says now". */
export async function rowNow(db: D1Database, id: string, rota: string): Promise<string> {
	const s = await getService(db, id);
	if (!s) return 'That service is no longer on the rota.';
	const jobs = jobsOf(s, rota);
	const day = longDate(s.date);
	if (jobs.length) return `${day}: you are on ${heldWordsOn(jobs, s)}.`;
	if (s.away.includes(rota)) return `${day}: you are marked away.`;
	return `${day}: you are not on a job.`;
}

export interface Deps {
	db: D1Database;
	sheet: SheetEnv;
	fetcher?: typeof fetch;
	/** Called after the Sheet said yes, to pull the new copy (best effort). */
	refresh?: () => Promise<unknown>;
	/** The clock, for "is today's service already over" (tests fix it). */
	now?: () => Date;
}

/** A past date, or today once those services (the person's own on that row) are over. */
async function happened(
	d: Deps,
	s: Parameters<typeof finishedToday>[1],
	today: string,
	rota: string
): Promise<boolean> {
	if (s.date < today) return true;
	if (s.date !== today) return false;
	return finishedToday(d.now?.() ?? new Date(), s, (await getMeta(d.db))?.setup, rota);
}

async function afterOk(d: Deps) {
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('refresh after action failed', e);
	}
}

const NOTE_MAX = 500;

/** "I can't make it": frees the person's jobs on that row (the swap form's logic in the Sheet). */
export async function cantMakeIt(
	d: Deps,
	rota: string,
	id: string,
	note: string,
	today: string,
	/** Per freed job, a rota name the volunteer suggested (already checked against the list). */
	suggested: Partial<Record<SlotKey, string>> = {},
	/** The leader writing it down for them (recorded-answers.ts): the same effect, said to be theirs. */
	recordedBy: string | null = null,
	/** The form said the person suggested would be asked (suggested-asks.ts). */
	told = false
): Promise<Outcome> {
	const s = await getService(d.db, id);
	if (!s) return { ok: false, message: 'That service is no longer on the rota.' };
	if (await happened(d, s, today, rota))
		return { ok: false, message: 'That service has already happened.' };
	const jobs = jobsOf(s, rota);
	if (!jobs.length) {
		return {
			ok: false,
			message: 'Someone changed this, here is what it says now.',
			current: await rowNow(d.db, id, rota)
		};
	}
	const trimmed = note.trim().slice(0, NOTE_MAX);
	const alert = d.sheet as AlertEnv;
	const r = await callAction(d.sheet, {
		action: 'cantMakeIt',
		by: rota,
		id,
		expected: jobs.map((j) => j.slot).join(','),
		...(trimmed ? { note: trimmed } : {})
	});
	await audit(d.db, recordedBy ?? rota, 'cantMakeIt', {
		id,
		ok: r.ok,
		reason: r.ok ? null : r.reason,
		...(recordedBy ? { recorded: true } : {})
	});
	if (!r.ok) {
		const current = ['stale', 'not_found', 'invalid'].includes(r.reason)
			? await rowNow(d.db, id, rota)
			: undefined;
		return { ok: false, message: refusalWords(r), current };
	}
	// Only after the Sheet took it: the coordinators' gaps card shows who gave it up.
	await recordDeclines(
		d.db,
		rota,
		id,
		jobs.map((j) => j.slot),
		suggested,
		undefined,
		recordedBy,
		told
	);
	// Each team's leaders hear about their own jobs only (Nathan, 2026-12-20). Photo and Video reach
	// the Creative leaders from the 5-minute pull (`creativeAlerts`).
	const avJobs = jobs.filter((j) => slotTeam(j.slot) === 'av');
	if (avJobs.length)
		await sendLeaderAlert(d.db, alert, cantAlert(s, avJobs, trimmed, !!recordedBy), {
			fetch: d.fetcher
		});
	await afterOk(d);
	return { ok: true, message: 'Thanks for telling us.' };
}

/** Mark or unmark "away" on one row. Someone with a job that day uses "can't make it". */
export async function setAway(
	d: Deps,
	rota: string,
	id: string,
	away: boolean,
	today: string
): Promise<Outcome> {
	const s = await getService(d.db, id);
	if (!s) return { ok: false, message: 'That service is no longer on the rota.' };
	if (await happened(d, s, today, rota))
		return { ok: false, message: 'That service has already happened.' };
	if (away && jobsOf(s, rota).length) {
		return {
			ok: false,
			message: `You are on ${heldWordsOn(jobsOf(s, rota), s)} that day. Use "I can't make it" instead, so the leaders know to find cover.`
		};
	}
	if (s.away.includes(rota) === away) return { ok: true, message: 'Already saved.' };
	// Hub first: the day is kept in D1 before the rota's own record hears of it.
	const hub = await hubSetDay(d.db, { person: rota, date: s.date, away, by: rota, source: 'self' });
	const r = await callAction(d.sheet, { action: 'setAway', by: rota, id, person: rota, away });
	await audit(d.db, rota, 'setAway', { id, away, ok: r.ok, reason: r.ok ? null : r.reason });
	if (hub) {
		await sheetAnswer(d.db, hub.ids, r);
		if (!away && hub.stillCovered) {
			await afterOk(d);
			return {
				ok: true,
				message: `${longDate(s.date)} is inside a longer time away. Change that on the month on My Schedule.`
			};
		}
		if (!r.ok) {
			return {
				ok: true,
				message: away
					? 'Saved in the hub. The rota has not taken it yet; the leaders can see that.'
					: 'Saved in the hub. The rota still shows you away; the leaders can see that.'
			};
		}
	}
	if (!r.ok) return { ok: false, message: refusalWords(r), current: await rowNow(d.db, id, rota) };
	await afterOk(d);
	return {
		ok: true,
		message: away ? `Saved: away on ${longDate(s.date)}.` : `Saved: back on ${longDate(s.date)}.`
	};
}

export const NEVER_WEEKS = ['1st', '2nd', '3rd', '4th', '5th'] as const;
export const FAV_JOBS = ['Stream', 'Sound', 'ProPresenter', 'Camera'] as const;

/** Read "1st, 3rd Sundays" -> ['1st', '3rd']. */
export function parseNever(v: string): string[] {
	return NEVER_WEEKS.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(v));
}

export interface WishesForm {
	services: string;
	maxPerMonth: string;
	best: string;
	never: string[];
	notRunning: boolean;
	with: string;
	notWith: string;
	fav: string;
}

/** Turn the form into a setMyWishes payload, checking against the Sheet's own lists. */
export function wishesPayload(
	f: WishesForm,
	choices: Choices | null,
	rotaNames: string[]
):
	| { ok: true; fields: { services: string; maxPerMonth: string; best: string; prefs: Prefs } }
	| { ok: false; message: string } {
	const inList = (v: string, list: string[] | undefined) => v === '' || !list || list.includes(v);
	if (!inList(f.services, choices?.services))
		return { ok: false, message: 'Pick a service from the list.' };
	if (!inList(f.maxPerMonth, choices?.maxPerMonth))
		return { ok: false, message: 'Pick how often from the list.' };
	if (!inList(f.best, choices?.contact))
		return { ok: false, message: 'Pick how to reach you from the list.' };
	if (f.fav && !(FAV_JOBS as readonly string[]).includes(f.fav))
		return { ok: false, message: 'Pick a favourite job from the list.' };
	const names = (v: string) =>
		v
			.split(/,|\band\b/)
			.map((s) => s.trim())
			.filter(Boolean);
	for (const [label, v] of [
		['Serve with', f.with],
		['Not with', f.notWith]
	] as const) {
		const unknown = names(v).filter((n) => !rotaNames.includes(n));
		if (unknown.length)
			return { ok: false, message: `${label}: ${unknown.join(', ')} is not a rota name.` };
	}
	const never = NEVER_WEEKS.filter((w) => f.never.includes(w));
	return {
		ok: true,
		fields: {
			services: f.services,
			maxPerMonth: f.maxPerMonth,
			best: f.best,
			prefs: {
				never: never.join(', '),
				notRunning: f.notRunning ? 'Yes' : '',
				with: names(f.with).join(', '),
				notWith: names(f.notWith).join(', '),
				fav: f.fav
			}
		}
	};
}

/** Wishes as stored now, for the form and for "here is what it says now". */
export function wishesOf(p: Person): WishesForm {
	return {
		services: p.services,
		maxPerMonth: p.maxPerMonth,
		best: p.best,
		never: parseNever(p.prefs.never),
		notRunning: p.prefs.notRunning === 'Yes',
		with: p.prefs.with,
		notWith: p.prefs.notWith,
		fav: p.prefs.fav
	};
}

export async function saveWishes(d: Deps, rota: string, f: WishesForm): Promise<Outcome> {
	const [meta, people] = await Promise.all([getMeta(d.db), listPeople(d.db)]);
	const check = wishesPayload(
		f,
		meta?.choices ?? null,
		people.map((p) => p.rota)
	);
	if (!check.ok) return check;
	const r = await callAction(d.sheet, { action: 'setMyWishes', by: rota, ...check.fields });
	await audit(d.db, rota, 'setMyWishes', { ok: r.ok, reason: r.ok ? null : r.reason });
	if (!r.ok) {
		const me = people.find((p) => p.rota === rota);
		const now = me ? wishesOf(me) : null;
		return {
			ok: false,
			message: refusalWords(r),
			current: now
				? `Services: ${now.services || 'not set'}. Up to ${now.maxPerMonth || '?'} a month. Best way to reach you: ${now.best || 'not set'}.`
				: undefined
		};
	}
	await afterOk(d);
	return { ok: true, message: 'Saved. The leaders will see it on the Roster.' };
}
