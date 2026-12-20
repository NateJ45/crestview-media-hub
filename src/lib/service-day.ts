// "The service day that matters now", from the clock (service-status.ts): today, until every
// service that day has passed its live window, then the day after. One rule for every screen
// that shows "this Sunday" (the palette's "Confirm my next Sunday", /admin "Who has confirmed",
// /admin/staff), so none of them is left on a Sunday that ended hours ago while My Sundays has
// moved on. Pure, so the rule is tested with a fixed clock (service-day.spec.ts).
import type { Service, Setup } from '#lib/rota-types.js';
import { PACK_MINUTES } from '#lib/console.js';
import {
	LIVE_MINUTES,
	churchClock,
	serviceMinutes,
	type ServiceLike
} from '#lib/service-status.js';
import { servicesOn as servicesOfRow } from '#lib/slots.js';
import { timeIn } from '#lib/special-services.js';
import { jobsOf, serviceTime, type ServiceName } from '#lib/team.js';

function nextDay(iso: string): string {
	const d = new Date(`${iso}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + 1);
	return d.toISOString().slice(0, 10);
}

/**
 * The timed services on `date`: every service of each regular row, or with `rota` only the
 * services that person has a job in. Special rows have no Setup time (their note has it), so
 * they add nothing and that day only moves on at midnight.
 */
export function servicesOn(
	rows: Pick<Service, 'date' | 'special' | 'slots'>[],
	setup: Setup | null | undefined,
	date: string,
	rota?: string
): ServiceLike[] {
	const out = new Map<string, string>();
	for (const r of rows) {
		if (r.date.slice(0, 10) !== date) continue;
		// Photo and Video cover every service, so the day runs until the last one is over.
		const on = servicesOfRow(r.slots, date);
		const names: ServiceName[] = rota
			? jobsOf(r, rota).flatMap((j) => (j.service === 'Both services' ? on : [j.service]))
			: on;
		for (const name of names) {
			const time = serviceTime(setup, name, date, r.special);
			if (time) out.set(name, time);
		}
	}
	return [...out].map(([name, time]) => ({ name, time }));
}

/** Where a day's services stand: still to start, on now, or over (packed down). */
export type ServiceState = 'upcoming' | 'on' | 'over';

/**
 * The one rule for "has this happened yet": on from the first start until the last service's
 * pack down ends (console.ts), then over. A day with no timed service (a special row) stays
 * upcoming on the day itself and is over at midnight.
 */
export function serviceState(now: Date, date: string, services: ServiceLike[]): ServiceState {
	const clock = churchClock(now);
	const day = date.slice(0, 10);
	if (day !== clock.date) return day < clock.date ? 'over' : 'upcoming';
	if (!services.length) return 'upcoming';
	const starts = services.map((s) => serviceMinutes(s.time));
	if (clock.minutes < Math.min(...starts)) return 'upcoming';
	return clock.minutes >= Math.max(...starts) + LIVE_MINUTES + PACK_MINUTES ? 'over' : 'on';
}

type Row = Pick<Service, 'date' | 'special' | 'slots'>;

/** `serviceState` for one row: the person's own services when they have a job on it, else all. */
export function rowState(
	now: Date,
	row: Row,
	setup: Setup | null | undefined,
	rota?: string
): ServiceState {
	const date = row.date.slice(0, 10);
	let services = rota ? servicesOn([row], setup, date, rota) : [];
	if (!services.length) services = servicesOn([row], setup, date);
	return serviceState(now, date, services);
}

/**
 * True only for a row dated today whose services are over. Lists that already start at `today`
 * use this, so an older date is left to the query (and a test's fixed `today` stays itself).
 */
export function finishedToday(
	now: Date,
	row: Row,
	setup: Setup | null | undefined,
	rota?: string
): boolean {
	return (
		row.date.slice(0, 10) === churchClock(now).date && rowState(now, row, setup, rota) === 'over'
	);
}

/**
 * A special service that is over today, by the same rule as any other (`serviceState`), from the
 * start in its own note. For lists of open jobs and for offering, asking about or taking one (Nathan,
 * 2026-12-20): nobody can fill a place at a service that has ended. One with no time in its note
 * stays until midnight. Screens that move on to the next day still use `rowState`.
 */
export function specialOver(
	now: Date,
	row: Pick<Service, 'date' | 'special'> & { note?: string }
): boolean {
	const time = row.special ? timeIn(row.note ?? '') : '';
	return (
		!!time &&
		row.date.slice(0, 10) === churchClock(now).date &&
		serviceState(now, row.date, [{ name: 'Special service', time }]) === 'over'
	);
}

/**
 * One usual service that is over today, by its own time rather than the day's last one: a band
 * plays one service, and nobody can fill a seat in it once it has ended. One with no time in
 * Setup stays until midnight.
 */
export function serviceOver(
	now: Date,
	date: string,
	name: ServiceName,
	setup: Setup | null | undefined
): boolean {
	const day = date.slice(0, 10);
	if (day !== churchClock(now).date) return false;
	const time = serviceTime(setup, name, day);
	return !!time && serviceState(now, day, [{ name, time }]) === 'over';
}

function shiftDay(iso: string, days: number): string {
	const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

/** A crew room opens this many days before its service day (the Wednesday before a Sunday). */
export const CREW_OPENS_DAYS_BEFORE = 4;
/** And leaves the rail this many days after it (the Wednesday after, when the next one opens). */
export const CREW_ARCHIVES_DAYS_AFTER = 3;

/** Where one service's crew room stands (team chat step 3, docs/REFERENCE.md "Team chat"). */
export type CrewPhase = 'early' | 'open' | 'over' | 'archived';

/**
 * The one rule for a Sunday crew room: `early` before the Wednesday before, `open` until that
 * service's own pack down ends (`serviceState`), `over` (read only) after it, and `archived`
 * from the Wednesday after (gone from the rail, still readable by leaders). `services` is the one
 * service the room is for; empty (a missing Setup time) means it goes read only at midnight.
 */
export function crewRoomPhase(now: Date, date: string, services: ServiceLike[]): CrewPhase {
	const today = churchClock(now).date;
	const day = date.slice(0, 10);
	if (today < shiftDay(day, -CREW_OPENS_DAYS_BEFORE)) return 'early';
	if (today >= shiftDay(day, CREW_ARCHIVES_DAYS_AFTER)) return 'archived';
	return serviceState(now, day, services) === 'over' ? 'over' : 'open';
}

/** The service dates whose crew rooms may be showing today (from the archive edge to the opening edge). */
export function crewWindow(now: Date): { from: string; to: string } {
	const today = churchClock(now).date;
	return {
		from: shiftDay(today, -(CREW_ARCHIVES_DAYS_AFTER - 1)),
		to: shiftDay(today, CREW_OPENS_DAYS_BEFORE)
	};
}

/** Today's date on the church clock, or the next day once all of `services` (today's) are over. */
export function currentServiceDay(now: Date, services: ServiceLike[]): string {
	const { date } = churchClock(now);
	return serviceState(now, date, services) === 'over' ? nextDay(date) : date;
}

/**
 * Both steps at once for a page that already has `today` (todayIso) and rows from today on:
 * `today`, or the day after once its services (or `rota`'s services) are over at `now`.
 * A `today` that is not the clock's date (a test, a preview) is returned as it is.
 */
export function serviceDayFor(
	today: string,
	now: Date,
	rows: Pick<Service, 'date' | 'special' | 'slots'>[],
	setup: Setup | null | undefined,
	rota?: string
): string {
	if (churchClock(now).date !== today) return today;
	return currentServiceDay(now, servicesOn(rows, setup, today, rota));
}

/** The five moods of the home on a service day (docs/TEAMS-PLAN.md "Sunday mode"). */
export type HomePhase = 'none' | 'eve' | 'arrive' | 'during' | 'after';

/** From this church time (5 pm) the evening before a service day is "the eve". */
export const EVE_FROM_MINUTES = 17 * 60;

/** What `homePhase` needs to know about the days around `now`. */
export interface HomeDays {
	/**
	 * Today's services as the viewer lives them (their own, else all of them). `null` = today has
	 * no service day; `[]` = a service day with no timed service (a special row): it stays
	 * `arrive` until midnight.
	 */
	today: ServiceLike[] | null;
	/** Tomorrow is a service day. */
	tomorrow: boolean;
}

/**
 * Which phase the home is in. The one place that decides it (no page or module compares a time
 * itself), built from `serviceState`: a live run (`currentRun`) is always `during`, whatever
 * the clock says; a service day is `arrive` until its first start, `during` until the last
 * pack down, `after` until midnight; a day with no service is `eve` from 5 pm when tomorrow
 * has one, else `none`. Today wins over tomorrow, so a Christmas Eve Thursday service after a
 * Wednesday one is `after` that evening, not `eve`.
 */
export function homePhase(now: Date, days: HomeDays, run?: { state: string } | null): HomePhase {
	if (run?.state === 'live') return 'during';
	const clock = churchClock(now);
	if (days.today) {
		const state = serviceState(now, clock.date, days.today);
		return state === 'upcoming' ? 'arrive' : state === 'on' ? 'during' : 'after';
	}
	return days.tomorrow && clock.minutes >= EVE_FROM_MINUTES ? 'eve' : 'none';
}
