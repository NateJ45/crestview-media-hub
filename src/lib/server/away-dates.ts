// Away dates, hub first (docs/ROTA-MASTER-PLAN.md stage 4, docs/REFERENCE.md "Availability"). With the
// Worker secret AWAY_HUB on, a save lands in D1 (`away_dates`) first; the caller then sends the
// same Sheet action as before and the row records what the Sheet said. Nothing here overwrites
// either side on its own: the comparison only lists what differs, a coordinator settles it.
import {
	WEEK_WORDS,
	countDifferences,
	covers,
	differences,
	isWish,
	type AwayRow,
	type AwaySource,
	type Difference
} from '#lib/away-dates.js';
import type { ActionResult, Person } from '#lib/rota-types.js';
import { SLOT_KEYS } from '#lib/rota-types.js';
import { addAway, endAway, endedAway, hubAway, liveAway, markSheet } from './away-store.js';
import { audit, currentCopy, todayIso } from './db.js';
import { callAction, type SheetEnv } from './sheet.js';

/** How far back an ended row still explains a Sheet-only day. */
const ENDED_DAYS = 120;

const neverOf = (v: string) => WEEK_WORDS.filter((w) => new RegExp(`\\b${w}\\b`, 'i').test(v));

/**
 * One day for one person, in the hub: mark it (a `date` row, kept once) or take it back (the
 * live `date` row is ended). Gives the ids touched, for `sheetAnswer`, and whether a longer
 * stretch still covers the day after a take-back.
 */
export async function hubSetDay(
	db: D1Database,
	i: { person: string; date: string; away: boolean; by: string; source: AwaySource },
	now = new Date()
): Promise<{ ids: number[]; stillCovered: boolean }> {
	if (i.away) {
		const { id } = await addAway(
			db,
			{ person: i.person, kind: 'date', from: i.date, to: i.date, by: i.by, source: i.source },
			now
		);
		return { ids: id ? [id] : [], stillCovered: true };
	}
	const live = (await liveAway(db, { person: i.person, from: i.date, to: i.date })).filter((r) =>
		covers(r, i.date)
	);
	const days = live.filter((r) => r.kind === 'date').map((r) => r.id);
	await endAway(db, days, i.by, i.person, now);
	return { ids: [], stillCovered: live.some((r) => r.kind !== 'date') };
}

/** Record the Sheet's answer on the rows a save made. Only the script's reason code is kept. */
export async function sheetAnswer(
	db: D1Database,
	ids: number[],
	r: ActionResult,
	now = new Date()
): Promise<void> {
	await markSheet(db, ids, r.ok ? 'sent' : 'refused', r.ok ? null : r.reason, now);
}

/**
 * The person's standing "never the Nth Sunday" weeks, set to exactly `weeks` in the hub: rows
 * no longer wanted are ended, new ones added. Gives every live wish row's id afterwards.
 */
export async function hubSetWishes(
	db: D1Database,
	person: string,
	weeks: string[],
	by: string,
	source: AwaySource = 'self',
	now = new Date()
): Promise<number[]> {
	const want = WEEK_WORDS.map((w, i) => (weeks.includes(w) ? i + 1 : 0)).filter(Boolean);
	const live = (await liveAway(db, { person })).filter(isWish);
	await endAway(
		db,
		live.filter((r) => !want.includes(r.week ?? 0)).map((r) => r.id),
		by,
		person,
		now
	);
	const ids: number[] = live.filter((r) => want.includes(r.week ?? 0)).map((r) => r.id);
	for (const week of want) {
		if (live.some((r) => r.week === week)) continue;
		const { id } = await addAway(
			db,
			{ person, kind: 'nth', from: null, to: null, week, by, source },
			now
		);
		if (id) ids.push(id);
	}
	return ids;
}

/** A person's own live rows, newest first (their page only; never anyone else's). */
export async function myAway(db: D1Database, rota: string, today = todayIso()): Promise<AwayRow[]> {
	return (await liveAway(db, { person: rota }))
		.filter((r) => r.to === null || r.to >= today)
		.reverse();
}

/**
 * With the switch on, each person's "never on" weeks as the hub holds them joined with the
 * Roster's, for the readers that rank by it (the draft helper). Off, the list comes back as is.
 */
export async function withHubWishes(db: D1Database, people: Person[]): Promise<Person[]> {
	if (!hubAway.on) return people;
	const live = (await liveAway(db)).filter(isWish);
	if (!live.length) return people;
	return people.map((p) => {
		const mine = live.filter((r) => r.person === p.rota).map((r) => WEEK_WORDS[(r.week ?? 1) - 1]);
		if (!mine.length) return p;
		const all = WEEK_WORDS.filter((w) => mine.includes(w) || neverOf(p.prefs.never).includes(w));
		return { ...p, prefs: { ...p.prefs, never: all.join(', ') } };
	});
}

/**
 * Every difference between the hub's away dates and the Sheet's, from `today` on. Reads the
 * Sheet's copy as synced (never the joined view the other readers get) and changes nothing.
 */
export async function awayDifferences(
	db: D1Database,
	today = todayIso(),
	now = new Date()
): Promise<Difference[]> {
	const since = new Date(now.getTime() - ENDED_DAYS * 86_400_000).toISOString();
	const [copy, live, ended] = await Promise.all([
		currentCopy(db),
		liveAway(db, { from: today }),
		endedAway(db, since)
	]);
	const rows = copy.services
		.filter((s) => s.date >= today)
		.map((s) => ({
			id: s.id,
			date: s.date,
			on: SLOT_KEYS.map((k) => s.slots[k] ?? '').filter(Boolean),
			away: s.away
		}));
	const onRota = new Set(copy.people.map((p) => p.rota));
	return differences(
		rows,
		// Someone no longer on the Roster is the Sheet's to tidy, not a difference to settle.
		live.filter((r) => onRota.has(r.person)),
		ended,
		copy.people.map((p) => ({ rota: p.rota, never: neverOf(p.prefs.never) }))
	);
}

export interface AwayCheck {
	day: string;
	at: string;
	hubOnly: number;
	sheetOnly: number;
	wishes: number;
}

/** The last nightly comparison, counts only. */
export async function lastAwayCheck(db: D1Database): Promise<AwayCheck | null> {
	const r = await db
		.prepare(`SELECT * FROM away_checks ORDER BY day DESC LIMIT 1`)
		.first<{ day: string; at: string; hub_only: number; sheet_only: number; wishes: number }>();
	return r
		? { day: r.day, at: r.at, hubOnly: r.hub_only, sheetOnly: r.sheet_only, wishes: r.wishes }
		: null;
}

/** For "Needs you": how many differences the last check found (0 with the switch off). */
export async function awayForQueue(db: D1Database): Promise<number> {
	if (!hubAway.on) return 0;
	try {
		const c = await lastAwayCheck(db);
		return c ? c.hubOnly + c.sheetOnly + c.wishes : 0;
	} catch {
		return 0;
	}
}

/**
 * The nightly check, asked on every 5-minute pull: once per church day it counts the
 * differences and keeps the three numbers (no names). Does nothing with the switch off, never
 * throws, and never changes an away date on either side.
 */
export async function maybeCheckAway(db: D1Database, on: boolean, now = new Date()): Promise<void> {
	if (!on) return;
	try {
		const day = todayIso(now);
		const done = await db.prepare(`SELECT 1 FROM away_checks WHERE day = ?`).bind(day).first();
		if (done) return;
		const c = countDifferences(await awayDifferences(db, day, now));
		await db
			.prepare(
				`INSERT INTO away_checks (day, at, hub_only, sheet_only, wishes) VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT (day) DO NOTHING`
			)
			.bind(day, now.toISOString(), c.hubOnly, c.sheetOnly, c.wishes)
			.run();
	} catch (e) {
		console.error('away check failed', (e as Error).message);
	}
}

// ---------- settling a difference (coordinators, one press each) ----------

export interface SettleDeps {
	db: D1Database;
	sheet: SheetEnv;
	fetcher?: typeof fetch;
	refresh?: () => Promise<unknown>;
}

export type Settled = { ok: true; message: string } | { ok: false; message: string };

/** Sheet-only day: keep it, by copying it into the hub. Re-checked against the copy first. */
export async function adoptSheetDay(
	db: D1Database,
	by: string,
	i: { rowId: string; person: string },
	today = todayIso()
): Promise<Settled> {
	const d = (await awayDifferences(db, today)).find(
		(x) => x.kind === 'sheet-only' && x.rowId === i.rowId && x.person === i.person
	);
	if (!d || d.kind !== 'sheet-only')
		return { ok: false, message: 'That one is already settled. The list is up to date now.' };
	await addAway(db, {
		person: d.person,
		kind: 'date',
		from: d.date,
		to: d.date,
		by,
		source: 'sheet',
		sheet: 'sent'
	});
	await audit(db, by, 'away:adopt', { id: d.rowId });
	return { ok: true, message: 'Copied into the hub.' };
}

/** Every Sheet-only day and every differing "never" list, copied into the hub in one go. */
export async function adoptAllFromSheet(
	db: D1Database,
	by: string,
	today = todayIso()
): Promise<Settled> {
	const all = await awayDifferences(db, today);
	let days = 0;
	let wishes = 0;
	for (const d of all) {
		if (d.kind === 'sheet-only') {
			const { added } = await addAway(db, {
				person: d.person,
				kind: 'date',
				from: d.date,
				to: d.date,
				by,
				source: 'sheet',
				sheet: 'sent'
			});
			if (added) days++;
		} else if (d.kind === 'wishes') {
			await markSheet(db, await hubSetWishes(db, d.person, d.sheet, by, 'sheet'), 'sent');
			wishes++;
		}
	}
	await audit(db, by, 'away:adopt-all', { days, wishes });
	return {
		ok: true,
		message: days || wishes ? 'Copied what the Sheet has into the hub.' : 'Nothing to copy.'
	};
}

/** Differing "never" weeks: take the Roster's, into the hub. */
export async function adoptSheetWishes(
	db: D1Database,
	by: string,
	person: string,
	today = todayIso()
): Promise<Settled> {
	const d = (await awayDifferences(db, today)).find(
		(x) => x.kind === 'wishes' && x.person === person
	);
	if (!d || d.kind !== 'wishes')
		return { ok: false, message: 'That one is already settled. The list is up to date now.' };
	await markSheet(db, await hubSetWishes(db, person, d.sheet, by, 'sheet'), 'sent');
	await audit(db, by, 'away:adopt-wishes', {});
	return { ok: true, message: 'The hub now has the Roster’s weeks.' };
}

/** Hub-only day: send it to the Sheet again through `setAway`, and record the answer. */
export async function sendHubDay(
	d: SettleDeps,
	by: string,
	i: { rowId: string; person: string },
	today = todayIso()
): Promise<Settled> {
	const diff = (await awayDifferences(d.db, today)).find(
		(x) => x.kind === 'hub-only' && x.rowId === i.rowId && x.person === i.person
	);
	if (!diff || diff.kind !== 'hub-only')
		return { ok: false, message: 'That one is already settled. The list is up to date now.' };
	const r = await callAction(
		d.sheet,
		{ action: 'setAway', by, id: diff.rowId, person: diff.person, away: true },
		d.fetcher
	);
	// A stretch covers many days, so one day's answer is only kept on a single-day row.
	if (diff.awayKind === 'date') await sheetAnswer(d.db, [diff.awayId], r);
	await audit(d.db, by, r.ok ? 'away:send' : 'away:send:refused', {
		id: diff.rowId,
		reason: r.ok ? null : r.reason
	});
	if (!r.ok)
		return { ok: false, message: 'The rota Sheet did not take it. Nothing changed; try again.' };
	try {
		await d.refresh?.();
	} catch (e) {
		console.error('refresh after away send failed', (e as Error).message);
	}
	return { ok: true, message: 'Sent to the rota Sheet.' };
}

/** Hub-only single day: end it in the hub instead (the Sheet is left as it is). */
export async function endHubDay(
	db: D1Database,
	by: string,
	i: { rowId: string; person: string },
	today = todayIso()
): Promise<Settled> {
	const diff = (await awayDifferences(db, today)).find(
		(x) => x.kind === 'hub-only' && x.rowId === i.rowId && x.person === i.person
	);
	if (!diff || diff.kind !== 'hub-only' || diff.awayKind !== 'date')
		return { ok: false, message: 'That one is already settled. The list is up to date now.' };
	await endAway(db, [diff.awayId], by);
	await audit(db, by, 'away:end', { id: diff.rowId });
	return { ok: true, message: 'Ended in the hub.' };
}
