// Services in time order (Nathan, 2026-12-19): wherever a person sees two or more services of one
// day, the earliest comes first. The time is the one for that date, so a date from before the swap
// reads in its own order, and a service added in the hub takes its place among them. With no known
// time: Contemporary, Traditional, then the added ones.
//
// This is for what people READ. The order rows, seats and stored strings are kept, compared and
// drafted in is `bySlot` (slots.ts) with no date: never change that one to fix a screen.
// Pure, no bindings.
import {
	catalog,
	churchToday,
	findService,
	isFirstService,
	serviceIds,
	serviceKeyOf,
	valueOn
} from './catalog.js';
import type { Setup } from './rota-types.js';
import type { ServiceName } from './team.js';

/** The part of Setup that says when the first two services start. */
export type FirstTimes = Pick<Setup, 'swapDate'> & {
	services: Pick<Setup['services'][number], 'key' | 'name' | 'before' | 'after'>[];
};

/** A regular service's start time ("9:00") on a date; null when none is set. */
export function startTime(
	setup: FirstTimes | null | undefined,
	name: ServiceName,
	date: string
): string | null {
	// A date's own time, or one changed from a date on, comes before the usual.
	const changed = valueOn(catalog(), serviceKeyOf(name), 'time', date);
	if (changed) return changed;
	// By the permanent key, so a rename changes nothing; a copy without keys still has the old words.
	const s = setup?.services.find((x) => (x.key ?? x.name) === name);
	// An added service keeps its own time; the first two's are in Setup, around the swap date.
	if (!s) return findService(name)?.time || null;
	if (!setup) return null;
	return setup.swapDate && date >= setup.swapDate ? s.after : s.before;
}

/** Minutes past midnight for a service time on either clock; null when it is not a time. */
export function timeMinutes(time: string): number | null {
	const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
	if (!m) return null;
	const h = Number(m[1]);
	const min = Number(m[2]);
	// The Sheet's rule: 7:00 to 11:59 is morning, 12:00 to 6:59 is afternoon. 13 and up is 24-hour.
	return (h >= 1 && h <= 6 ? h + 12 : h) * 60 + min;
}

/** Where a service stands when no time says: the first two, then the added ones in their order. */
function usualPlace(name: ServiceName): number {
	if (name === 'Contemporary') return 0;
	if (name === 'Traditional') return 1;
	const at = serviceIds(true).indexOf(name);
	// 'Both services' (a whole-day job) and anything that is no service come last.
	return at < 0 ? 999 : 2 + at;
}

/**
 * Sorts service ids by their start on a date, earliest first; one with no time after those with
 * one. With no date it is today's order, for a menu or a filter that is about no one day.
 */
export function byServiceTime(
	date?: string,
	setup?: FirstTimes | null
): (a: ServiceName, b: ServiceName) => number {
	const day = date?.slice(0, 10) || churchToday();
	const times = setup ?? catalog().firstTimes;
	const known = new Map<ServiceName, number>();
	const at = (name: ServiceName): number => {
		let v = known.get(name);
		if (v === undefined) {
			const time = findService(name) ? startTime(times, name, day) : null;
			v = (time ? timeMinutes(time) : null) ?? 24 * 60;
			known.set(name, v);
		}
		return v;
	};
	return (a, b) => at(a) - at(b) || usualPlace(a) - usualPlace(b);
}

/**
 * Every service, earliest first: what a menu, a filter or a set of columns lists. Retired ones only
 * when asked for; the first two always.
 */
export const orderedServiceIds = (retired = false, date?: string): ServiceName[] =>
	inTimeOrder(
		['Contemporary', 'Traditional', ...serviceIds(retired).filter((id) => !isFirstService(id))],
		date
	);

/** Rows that each name a day and a service: by day, then the earliest service first. */
export function byDayThenService<T>(
	rows: readonly T[],
	of: (row: T) => { date: string; service: ServiceName }
): T[] {
	const sorts = new Map<string, ReturnType<typeof byServiceTime>>();
	return rows
		.map((row) => ({ row, ...of(row) }))
		.sort((a, b) => {
			if (a.date !== b.date) return a.date < b.date ? -1 : 1;
			const sort = sorts.get(a.date) ?? byServiceTime(a.date);
			sorts.set(a.date, sort);
			return sort(a.service, b.service);
		})
		.map((x) => x.row);
}

/** Service ids earliest first on a date (today's order when none is given). */
export const inTimeOrder = <T extends ServiceName>(
	names: readonly T[],
	date?: string,
	setup?: FirstTimes | null
): T[] => [...names].sort(byServiceTime(date, setup));
