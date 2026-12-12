// "When I can't serve" (docs/REFERENCE.md "Availability"): the next twelve Sundays and special services as
// tiles, and what saving them sends. The rota's own record holds away dates and wishes: nothing is stored
// here beyond the hub's `away_dates`. Saving goes through the same check-in action as /my/check-in (behind FORMS_IN_APP), and
// "never on the Nth Sunday" through setMyWishes only when it changed.
import type { Person, Service, Setup } from '#lib/rota-types.js';
import { finishedToday } from '#lib/service-day.js';
import { jobWords, jobsOf } from '#lib/team.js';
import {
	checkInDates,
	checkInPayload,
	sendForm,
	type CheckInContext,
	type FormDeps,
	type FormResult
} from './forms.js';
import { NEVER_WEEKS, parseNever, saveWishes, wishesOf, type Deps } from './team-actions.js';
import type { ActionResult } from '#lib/rota-types.js';
import { WEEK_WORDS, covers, isWish, type AwayRow } from '#lib/away-dates.js';
import { addAway, endAway, liveAway, markSheet } from './away-store.js';
import { hubSetDay, hubSetWishes, sheetAnswer } from './away-dates.js';
import { audit, sheetAwayOf } from './db.js';
import { takeSelfLimit } from './self-limits.js';
import { callAction, type SheetEnv } from './sheet.js';

export const AVAILABILITY_SUNDAYS = 12;

export type TileState =
	/** Can be marked "Can't do". */
	| 'free'
	/** Already marked away in the rota. */
	| 'away'
	/** Holds a job that day: "I can't make it" is the way, so the coordinators find cover. */
	| 'on';

export interface DayTile {
	date: string;
	/** The special service's note, '' for an ordinary Sunday. */
	note: string;
	state: TileState;
	/** Their jobs that day, in words. */
	jobs: string;
	/** The row to open "I can't make it" for. */
	rowId: string;
	/** Which Sunday of the month ("1st"), '' on a weekday. */
	week: string;
}

const isSunday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay() === 0;

/** "1st" for the first Sunday of its month, and so on; '' when the date is not a Sunday. */
export function weekOfMonth(iso: string): string {
	if (!isSunday(iso)) return '';
	return NEVER_WEEKS[Math.ceil(Number(iso.slice(8, 10)) / 7) - 1] ?? '';
}

/**
 * The next twelve Sundays, plus any special service on another day among them, from the same
 * list of dates the check-in accepts. A day whose services are over today is left out.
 */
export function availabilityTiles(
	rows: Service[],
	rota: string,
	setup: Setup | null,
	today: string,
	now = new Date()
): DayTile[] {
	const out: DayTile[] = [];
	let sundays = 0;
	for (const { date } of checkInDates(rows, today)) {
		if (sundays >= AVAILABILITY_SUNDAYS) break;
		if (isSunday(date)) sundays++;
		const day = rows.filter((r) => r.date === date);
		if (day.length && day.every((r) => finishedToday(now, r, setup, rota))) continue;
		const mine = day.flatMap((r) => jobsOf(r, rota));
		const on = day.find((r) => jobsOf(r, rota).length);
		out.push({
			date,
			note: day.find((r) => r.special)?.note ?? '',
			state: mine.length ? 'on' : day.some((r) => r.away.includes(rota)) ? 'away' : 'free',
			jobs: jobWords(mine),
			rowId: on?.id ?? day[0]?.id ?? '',
			week: weekOfMonth(date)
		});
	}
	return out;
}

export interface AvailabilityInput {
	/** Dates newly marked "Can't do". */
	away: string[];
	often: string;
	services: string;
	contact: string;
	/** "1st" .. "5th" */
	never: string[];
}

export interface AvailabilityDeps extends FormDeps {
	team: Deps;
}

const sameWeeks = (a: string[], b: string[]) =>
	NEVER_WEEKS.every((w) => a.includes(w) === b.includes(w));

export type AvailabilityResult = FormResult | { state: 'ok'; wishes: 'saved' | 'not-saved' };

/**
 * Send the picker to the rota. Only dates still free for this person are sent (never one they
 * hold a job on, so a save cannot quietly leave a job without cover), as one check-in with no
 * note, which the rota answers without emailing anyone. Callers check FORMS_IN_APP.
 */
export async function saveAvailability(
	d: AvailabilityDeps,
	rota: string,
	input: AvailabilityInput,
	ctx: { tiles: DayTile[]; check: CheckInContext; me: Person | undefined }
): Promise<AvailabilityResult> {
	const free = new Set(ctx.tiles.filter((t) => t.state === 'free').map((t) => t.date));
	const away = [...new Set(input.away)];
	if (away.some((a) => !free.has(a)))
		return {
			state: 'invalid',
			message: 'One of those days has changed on the rota. Look again and send it once more.'
		};
	const built = checkInPayload(
		rota,
		{
			services: input.services,
			often: input.often,
			contact: input.contact,
			away,
			later: '',
			phone: '',
			note: ''
		},
		ctx.check
	);
	const result = await sendForm(d, rota, built);
	if (result.state !== 'ok' || !ctx.me) return result;
	const never = NEVER_WEEKS.filter((w) => input.never.includes(w));
	if (sameWeeks(never, parseNever(ctx.me.prefs.never))) return result;
	// The other wishes go back exactly as they are, with what was just checked in.
	const wishes = await saveWishes(d.team, rota, {
		...wishesOf(ctx.me),
		services: input.services,
		maxPerMonth: String(input.often),
		best: input.contact,
		never: [...never]
	});
	return { state: 'ok', wishes: wishes.ok ? 'saved' : 'not-saved' };
}

// ---------- hub first ----------
// The hub keeps each save in `away_dates` first, then sends the rota the same `setAway` the
// rest of the team area uses, one per service row, and records on the hub row whether the
// rota took every one. The person is always the viewer.

/** Longest stretch one save may cover. */
export const STRETCH_MAX_DAYS = 120;
/** How far ahead a stretch may start. */
export const STRETCH_AHEAD_DAYS = 366;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayCount = (a: string, b: string) =>
	Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export type HubResult =
	{ ok: true; message: string; refused: number } | { ok: false; message: string };

/**
 * After an away save: rebuild the mirror (the `refresh` the page gives, `requestPull`), so the
 * tiles, the leaders' Schedule and the cover lists show it on the next load. These saves never
 * called it before 2026-12-11, so only the 5-minute pull caught them up. A failure only logs.
 */
async function rebuilt(d: { refresh?: () => Promise<unknown> }) {
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('refresh after an away save failed', e);
	}
}

/** One `setAway` per row; gives how many the rota refused and the first refusal. */
async function sendRows(
	d: { sheet: SheetEnv; fetcher?: typeof fetch },
	rota: string,
	rows: Service[],
	away: boolean
): Promise<ActionResult> {
	let first: ActionResult = { ok: true, version: '' };
	for (const row of rows) {
		const r = await callAction(d.sheet, {
			action: 'setAway',
			by: rota,
			id: row.id,
			person: rota,
			away
		});
		if (!r.ok && first.ok) first = r;
	}
	return first;
}

const sheetWords = (r: ActionResult, n: number) =>
	r.ok
		? ''
		: ` The rota has not taken ${n === 1 ? 'it' : 'all of it'} yet; the leaders can see that.`;

/**
 * Tiles marked or taken back: each day is kept in the hub, then every row of it (only rows
 * the person holds no job on) is sent to the rota. Only free tiles can be marked and only
 * away tiles taken back, so a save never leaves a job without cover.
 */
export async function saveDaysHub(
	d: FormDeps,
	rota: string,
	input: { away: string[]; back: string[] },
	ctx: { tiles: DayTile[]; rows: Service[] },
	now = new Date()
): Promise<HubResult> {
	const free = new Set(ctx.tiles.filter((t) => t.state === 'free').map((t) => t.date));
	const gone = new Set(ctx.tiles.filter((t) => t.state === 'away').map((t) => t.date));
	const away = [...new Set(input.away)];
	const back = [...new Set(input.back)];
	if (!away.length && !back.length) return { ok: false, message: 'Pick a Sunday first.' };
	if (away.some((a) => !free.has(a)) || back.some((b) => !gone.has(b)))
		return {
			ok: false,
			message: 'One of those days has changed on the rota. Look again and save it once more.'
		};
	const sheet = await sheetAwayOf(
		d.db,
		ctx.rows.map((r) => r.id)
	);
	const inSheet = (id: string) => (sheet.get(id) ?? []).includes(rota);
	let refused = 0;
	let inside = 0;
	for (const [dates, isAway] of [
		[away, true],
		[back, false]
	] as const) {
		for (const date of dates) {
			const hub = await hubSetDay(
				d.db,
				{ person: rota, date, away: isAway, by: rota, source: 'self' },
				now
			);
			if (!isAway && hub.stillCovered) {
				inside++;
				continue;
			}
			const rows = ctx.rows.filter(
				(r) => r.date === date && !jobsOf(r, rota).length && inSheet(r.id) !== isAway
			);
			const r = await sendRows(d, rota, rows, isAway);
			await sheetAnswer(d.db, hub.ids, r, now);
			if (!r.ok) refused++;
		}
	}
	await audit(d.db, rota, 'away:days', { away: away.length, back: back.length, refused });
	await rebuilt(d);
	const words =
		inside > 0
			? ' A day inside a longer time away stays away: take back the whole stretch below.'
			: '';
	return {
		ok: true,
		refused,
		message: `Saved.${words}${refused ? ' The rota has not taken all of it yet; the leaders can see that.' : ''}`
	};
}

export interface StretchInput {
	from: string;
	to: string;
	/** 0 = every day in it, 1 to 5 = only that Sunday of each month. */
	week: number;
}

/** Check a stretch: real dates, in order, from today on, not too long or too far ahead. */
export function checkStretch(i: StretchInput, today: string): string | null {
	if (!ISO.test(i.from) || !ISO.test(i.to)) return 'Pick the first and last day.';
	if (i.to < i.from) return 'The last day comes before the first one.';
	if (i.from < today) return 'The first day has already gone.';
	if (dayCount(today, i.from) > STRETCH_AHEAD_DAYS) return 'That is more than a year ahead.';
	if (dayCount(i.from, i.to) > STRETCH_MAX_DAYS)
		return `That is longer than ${STRETCH_MAX_DAYS} days. Save it as two stretches.`;
	if (!Number.isInteger(i.week) || i.week < 0 || i.week > 5) return 'Pick which Sundays.';
	return null;
}

/**
 * "Away from ... to ..." (optionally only the Nth Sunday in it): one hub row, then `setAway`
 * for each row it covers that the person holds no job on. A job inside the stretch stays
 * theirs: the answer names those days so they can use "I can't make it".
 */
export async function saveStretch(
	d: FormDeps,
	rota: string,
	input: StretchInput,
	ctx: { rows: Service[]; today: string },
	now = new Date()
): Promise<HubResult> {
	const bad = checkStretch(input, ctx.today);
	if (bad) return { ok: false, message: bad };
	if (!(await takeSelfLimit(d.db, 'away', rota, ctx.today)))
		return { ok: false, message: 'That is a lot of stretches for one day. Try again tomorrow.' };
	const sheet = await sheetAwayOf(
		d.db,
		ctx.rows.map((r) => r.id)
	);
	const inSheet = (id: string) => (sheet.get(id) ?? []).includes(rota);
	const kind = input.week ? 'nth' : 'range';
	const { id } = await addAway(
		d.db,
		{
			person: rota,
			kind,
			from: input.from,
			to: input.to,
			week: input.week || null,
			by: rota,
			source: 'self'
		},
		now
	);
	const row = { kind, from: input.from, to: input.to, week: input.week || null } as const;
	const inside = ctx.rows.filter((r) => covers(row, r.date));
	const jobs = [...new Set(inside.filter((r) => jobsOf(r, rota).length).map((r) => r.date))];
	const send = inside.filter((r) => !jobsOf(r, rota).length && !inSheet(r.id));
	const r = await sendRows(d, rota, send, true);
	await sheetAnswer(d.db, [id], r, now);
	await audit(d.db, rota, 'away:stretch', { days: inside.length, ok: r.ok });
	await rebuilt(d);
	const jobWordsNote = jobs.length
		? ` You still have a job on ${jobs.length === 1 ? 'one of those days' : `${jobs.length} of those days`}: use "I can't make it" for ${jobs.length === 1 ? 'it' : 'each'}.`
		: '';
	return {
		ok: true,
		refused: r.ok ? 0 : 1,
		message: `Saved.${jobWordsNote}${sheetWords(r, 2)}`
	};
}

/**
 * Take back one of the person's own rows: it is ended in the hub, and every row it covered
 * that no other live row still covers is sent back to the rota as not away.
 */
export async function endMine(
	d: FormDeps,
	rota: string,
	id: number,
	ctx: { rows: Service[] },
	now = new Date()
): Promise<HubResult> {
	const mine = await liveAway(d.db, { person: rota });
	const row = mine.find((r) => r.id === id);
	if (!row) return { ok: false, message: 'That is already taken back.' };
	await endAway(d.db, [id], rota, rota, now);
	const sheet = await sheetAwayOf(
		d.db,
		ctx.rows.map((r) => r.id)
	);
	const inSheet = (sid: string) => (sheet.get(sid) ?? []).includes(rota);
	const rest = mine.filter((r) => r.id !== id);
	const back = ctx.rows.filter(
		(s) => covers(row, s.date) && inSheet(s.id) && !rest.some((r) => covers(r, s.date))
	);
	const r = await sendRows(d, rota, back, false);
	await sheetAnswer(d.db, [id], r, now);
	await audit(d.db, rota, 'away:end-own', { rows: back.length, ok: r.ok });
	await rebuilt(d);
	return { ok: true, refused: r.ok ? 0 : 1, message: `Taken back.${sheetWords(r, 2)}` };
}

/**
 * "Never these weeks": kept in the hub, then sent to the Roster through `setMyWishes` (the
 * other wishes go back exactly as they are).
 */
export async function saveWeeksHub(
	d: AvailabilityDeps,
	rota: string,
	weeks: string[],
	me: Person | undefined,
	now = new Date()
): Promise<HubResult> {
	if (!me) return { ok: false, message: 'You are not on the Roster, so there is nothing to save.' };
	const never = NEVER_WEEKS.filter((w) => weeks.includes(w));
	const ids = await hubSetWishes(d.db, rota, [...never], rota, 'self', now);
	const r = await saveWishes(d.team, rota, { ...wishesOf(me), never: [...never] });
	await markSheet(d.db, ids, r.ok ? 'sent' : 'refused', r.ok ? null : 'refused', now);
	return {
		ok: true,
		refused: r.ok ? 0 : 1,
		message: r.ok
			? 'Saved.'
			: 'Saved in the hub. The Roster has not taken it yet; the leaders can see that.'
	};
}

export interface MyAwayItem {
	id: number;
	/** Plain words: "1 to 31 July", "Every 1st Sunday", "Sun 7 December". */
	what: string;
	/** "Not yet on the rota": calm words, never red. */
	waiting: boolean;
}

/** "Sun, Dec 13" for a single day; "Jul 1" for the ends of a stretch (the weekday is noise there). */
const shortDay = (iso: string, weekday = true) =>
	new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		...(weekday ? { weekday: 'short' } : {}),
		day: 'numeric',
		month: 'short',
		timeZone: 'UTC'
	});

/** The person's own live rows, in words, for the list with "Take back" (single days and stretches). */
export function myAwayItems(rows: AwayRow[]): MyAwayItem[] {
	return rows
		.filter((r) => !isWish(r))
		.map((r) => {
			const span =
				r.from === r.to
					? shortDay(r.from!)
					: `${shortDay(r.from!, false)} to ${shortDay(r.to!, false)}`;
			return {
				id: r.id,
				what: r.kind === 'nth' ? `${WEEK_WORDS[(r.week ?? 1) - 1]} Sundays, ${span}` : span,
				waiting: r.sheet !== 'sent' && r.sheet !== 'none'
			};
		});
}
