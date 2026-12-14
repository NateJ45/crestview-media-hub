// "I'm here": a volunteer's own arrival at the booth for the service day. App-owned in D1
// (table arrivals, migrations/0105); nothing goes to the Sheet and nobody is emailed. Modelled
// on confirmations.ts: the person is ALWAYS `locals.rota`, the server re-checks the date, the
// window and that they hold a slot (or the standby place) that day, and a GET never records.
//
// One live arrival per person per date (a guarded INSERT plus a partial unique index).
// Undo marks the row; nothing is deleted. Off unless ARRIVALS is "on" (arrivals.ts, SWITCH.md).
import { error } from '@sveltejs/kit';
import {
	STANDBY_ARRIVE_BEFORE,
	UNDO_MINUTES,
	arrivalWindow,
	arrivalsOn,
	clock24,
	windowPhase,
	type ArrivalSource,
	type ArrivalWindow,
	type HereState
} from '#lib/arrivals.js';
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
import { allSlots } from '#lib/slots.js';
import { CHURCH_TZ, churchClock, churchTimeToUtc } from '#lib/service-status.js';
import { serviceOfGroup } from '#lib/live-run.js';
import { serviceTime, timeMinutes, withAmPm, type ServiceName } from '#lib/team.js';
import { audit, getMeta, listChecklists, servicesInRange } from './db.js';
import { setPreflight, type PreflightStep } from './live.js';
import { loadThisSunday, toCard } from './team-sundays.js';

/** The route guard: with the switch off these routes do not exist (a plain 404). */
export function requireArrivalsOn(env: { ARRIVALS?: string }): void {
	if (!arrivalsOn(env)) error(404, 'Not found');
}

export type ArrivalOutcome = { ok: true; message: string } | { ok: false; message: string };

export interface ArrivalRow {
	person: string;
	date: string;
	at: string;
	source: ArrivalSource;
}

interface Raw {
	person: string;
	date: string;
	checked_in_at: string;
	source: string;
}

const toRow = (r: Raw): ArrivalRow => ({
	person: r.person,
	date: r.date,
	at: r.checked_in_at,
	source: r.source === 'qr' ? 'qr' : 'button'
});

const minutesWords = (m: number) =>
	withAmPm(`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);

// ---------- the window ----------

/**
 * When `rota` may check in on `date`, from the rota copy: null when they hold no slot (and
 * no standby place) that day, or are marked away. The arrive-by is the checklist's own minutes
 * or the role guide's rule (toCard); a standby has none, so the first service minus 45 minutes.
 */
export async function windowFor(
	db: D1Database,
	rota: string,
	date: string
): Promise<ArrivalWindow | null> {
	if (!rota) return null;
	const [meta, lists, rows] = await Promise.all([
		getMeta(db),
		listChecklists(db),
		servicesInRange(db, date, date)
	]);
	const setup = meta?.setup ?? null;
	const arrives: number[] = [];
	const starts: number[] = [];
	let found = false;
	for (const s of rows) {
		if (s.away.includes(rota)) continue;
		for (const j of toCard(s, rota, setup, lists, date).jobs) {
			found = true;
			const times = [j.time, j.also]
				.map((t) => (t ? timeMinutes(t) : null))
				.filter((n): n is number => n !== null);
			starts.push(...times);
			const a = j.arrive ? timeMinutes(j.arrive) : null;
			// An arrive-by before seven reads as the afternoon: fall back to the first start.
			if (a !== null && times.length) arrives.push(Math.min(a, ...times));
		}
		if (s.standby === rota) {
			found = true;
			const times = (['Traditional', 'Contemporary'] as const)
				.map((n) => serviceTime(setup, n, s.date, s.special))
				.map((t) => (t ? timeMinutes(t) : null))
				.filter((n): n is number => n !== null);
			starts.push(...times);
			if (times.length) arrives.push(Math.min(...times) - STANDBY_ARRIVE_BEFORE);
		}
	}
	return found ? arrivalWindow(arrives, starts) : null;
}

// ---------- reads ----------

/** The person's live (not undone) arrival for a date, or null. */
export async function liveArrival(
	db: D1Database,
	person: string,
	date: string
): Promise<ArrivalRow | null> {
	const r = await db
		.prepare(
			`SELECT person, date, checked_in_at, source FROM arrivals
			 WHERE date = ? AND person = ? AND undone_at IS NULL`
		)
		.bind(date, person)
		.first<Raw>();
	return r ? toRow(r) : null;
}

/** Every live arrival for a date, earliest first (coordinators: `rota.read`). */
export async function arrivalsOnDate(db: D1Database, date: string): Promise<ArrivalRow[]> {
	const { results } = await db
		.prepare(
			`SELECT person, date, checked_in_at, source FROM arrivals
			 WHERE date = ? AND undone_at IS NULL ORDER BY checked_in_at`
		)
		.bind(date)
		.all<Raw>();
	return results.map(toRow);
}

/**
 * What the cards need for today, for this person only: null when they are not on today's
 * rota. Read only: it never records anything.
 */
export async function hereState(
	db: D1Database,
	rota: string,
	now = new Date()
): Promise<HereState | null> {
	const { date } = churchClock(now);
	const w = await windowFor(db, rota, date);
	if (!w) return null;
	const mine = await liveArrival(db, rota, date);
	const opensAt = churchTimeToUtc(date, clock24(w.open)) ?? now;
	const closesAt = churchTimeToUtc(date, clock24(w.close)) ?? now;
	return {
		date,
		opensAt: opensAt.toISOString(),
		closesAt: closesAt.toISOString(),
		opensWords: minutesWords(w.open),
		checkedInAt: mine?.at ?? null,
		undoUntil: mine ? new Date(Date.parse(mine.at) + UNDO_MINUTES * 60_000).toISOString() : null
	};
}

// ---------- writes ----------

const clockWords = (d: Date) =>
	new Intl.DateTimeFormat('en-US', {
		timeZone: CHURCH_TZ,
		hour: 'numeric',
		minute: '2-digit'
	}).format(d);

/**
 * "I'm here". Only today, only in the window, only for someone who holds a slot (or the
 * standby place) on the rota copy. One live arrival per person per day: a second tap changes
 * nothing and says the same words. The date is the church's today, never a form field.
 */
export async function checkIn(
	db: D1Database,
	person: string,
	now: Date,
	source: ArrivalSource = 'button'
): Promise<ArrivalOutcome> {
	const clock = churchClock(now);
	const w = await windowFor(db, person, clock.date);
	if (!w) {
		return {
			ok: false,
			message: "You're not on today's rota, so there is nothing to check in to."
		};
	}
	const phase = windowPhase(clock.minutes, w);
	if (phase === 'early')
		return { ok: false, message: `Check-in opens at ${minutesWords(w.open)}.` };
	if (phase === 'closed') return { ok: false, message: "Today's services are over." };
	const r = await db
		.prepare(
			`INSERT INTO arrivals (date, person, checked_in_at, source)
			 SELECT ?1, ?2, ?3, ?4
			 WHERE NOT EXISTS (
			   SELECT 1 FROM arrivals WHERE date = ?1 AND person = ?2 AND undone_at IS NULL
			 )`
		)
		.bind(clock.date, person, now.toISOString(), source)
		.run()
		.catch(() => null);
	if (r?.meta.changes) await audit(db, person, 'arrive', { date: clock.date, source });
	// A double tap (or a lost race) lands here too: they are checked in either way.
	const mine = await liveArrival(db, person, clock.date);
	if (!mine) return { ok: false, message: 'That did not save. Please try again.' };
	return { ok: true, message: `You're checked in, ${clockWords(new Date(mine.at))}.` };
}

/**
 * ONE "I'm here" (2026-11-30). Two stores sit behind the one tap: the day's arrival (above) and
 * the station's pre-flight "here" (live.ts, live_preflight). This is the arrival side: it checks
 * in, then also says "here" at every station the person holds today, so a live run (now or later
 * that day) already counts them without a second tap. Only called with ARRIVALS on.
 */
export async function imHere(
	db: D1Database,
	person: string,
	now: Date,
	source: ArrivalSource = 'button'
): Promise<ArrivalOutcome> {
	const r = await checkIn(db, person, now, source);
	if (!r.ok) return r;
	const { date } = churchClock(now);
	const mine = await liveArrival(db, person, date);
	if (!mine) return r;
	const team = await loadThisSunday(db, person, date);
	if (team.date !== date) return r;
	const services = new Set<ServiceName>();
	for (const row of team.rows)
		for (const g of row.groups)
			if (g.members.some((m) => m.you && !m.needed)) services.add(serviceOfGroup(g.kind));
	for (const service of services)
		await setPreflight(db, person, date, service, 'here', new Date(mine.at));
	return r;
}

/**
 * The station side of the same tap (live/me: "here" or "ready" on a station). Always records the
 * station's pre-flight step as before; with ARRIVALS on it also records today's arrival when
 * there is none yet and the window allows it. Outside the window the arrival is simply not
 * stored and the station tap still counts. With ARRIVALS off nothing but the station changes.
 */
export async function stationTap(
	db: D1Database,
	person: string,
	date: string,
	service: ServiceName,
	step: PreflightStep,
	now: Date,
	arrivals: boolean
): Promise<void> {
	await setPreflight(db, person, date, service, step, now);
	if (arrivals && step !== 'not-ready') await checkIn(db, person, now, 'button');
}

/** Take a check-in back, within UNDO_MINUTES. The row is marked, not deleted. */
export async function undoCheckIn(
	db: D1Database,
	person: string,
	now: Date
): Promise<ArrivalOutcome> {
	const { date } = churchClock(now);
	const cutoff = new Date(now.getTime() - UNDO_MINUTES * 60_000).toISOString();
	const r = await db
		.prepare(
			`UPDATE arrivals SET undone_at = ?
			 WHERE date = ? AND person = ? AND undone_at IS NULL AND checked_in_at >= ?`
		)
		.bind(now.toISOString(), date, person, cutoff)
		.run();
	if (r.meta.changes) {
		// The station "here" this tap made (same moment, not yet "ready") goes with it.
		const was = await db
			.prepare(`SELECT checked_in_at FROM arrivals WHERE date = ? AND person = ? AND undone_at = ?`)
			.bind(date, person, now.toISOString())
			.first<{ checked_in_at: string }>();
		if (was)
			await db
				.prepare(
					`DELETE FROM live_preflight WHERE date = ? AND person = ? AND here_at = ? AND ready_at IS NULL`
				)
				.bind(date, person, was.checked_in_at)
				.run();
		await audit(db, person, 'arrive.undo', { date });
		return { ok: true, message: 'Undone. Tap "I\'m here" again when you arrive.' };
	}
	if (await liveArrival(db, person, date)) {
		return { ok: false, message: 'That was a while ago. Tell a leader if it is wrong.' };
	}
	return { ok: true, message: 'You were not checked in.' };
}

// ---------- the coordinators' view ----------

export interface ArrivalBoard {
	date: string;
	/** Who is here, earliest first, with their jobs. */
	here: { person: string; at: string; slots: SlotKey[]; standby: boolean }[];
	/** Holding a slot today, not here yet (and not away). Neutral, never red. */
	notYet: { person: string; slots: SlotKey[] }[];
	/** People holding a slot today (away people left out) and how many of them are here. */
	expected: number;
	checkedIn: number;
}

/**
 * The service day as a coordinator sees it: who has checked in and who has not yet. Null when
 * the rota copy has no row that day. Names stay inside `/admin` (rota.read); the daily stats
 * keep the two counts only.
 */
export async function arrivalBoard(db: D1Database, date: string): Promise<ArrivalBoard | null> {
	const rows = await servicesInRange(db, date, date);
	if (!rows.length) return null;
	const held = new Map<string, SlotKey[]>();
	const standby = new Set<string>();
	for (const s of rows) {
		for (const k of allSlots(s.slots)) {
			const who = s.slots[k];
			if (!who || who === NOT_NEEDED || s.away.includes(who)) continue;
			held.set(who, [...(held.get(who) ?? []), k]);
		}
		if (s.standby && !s.away.includes(s.standby)) standby.add(s.standby);
	}
	const live = await arrivalsOnDate(db, date);
	const here = live.map((a) => ({
		person: a.person,
		at: a.at,
		slots: held.get(a.person) ?? [],
		standby: !held.has(a.person) && standby.has(a.person)
	}));
	const hereNames = new Set(live.map((a) => a.person));
	const notYet = [...held]
		.filter(([p]) => !hereNames.has(p))
		.map(([person, slots]) => ({ person, slots }));
	return {
		date,
		here,
		notYet,
		expected: held.size,
		checkedIn: [...held.keys()].filter((p) => hereNames.has(p)).length
	};
}
