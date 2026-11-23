// "The service day that matters now", from the clock (service-status.ts): today, until every
// service that day has passed its live window, then the day after. One rule for every screen
// that shows "this Sunday" (the palette's "Confirm my next Sunday", /admin "Who has confirmed",
// /admin/staff), so none of them is left on a Sunday that ended hours ago while My Sundays has
// moved on. Pure, so the rule is tested with a fixed clock (service-day.spec.ts).
import type { Service, Setup } from '#lib/rota-types.js';
import { churchClock, servicesOver, type ServiceLike } from '#lib/service-status.js';
import { jobsOf, serviceTime, type ServiceName } from '#lib/team.js';

const NAMES: ServiceName[] = ['Contemporary', 'Traditional'];

function nextDay(iso: string): string {
	const d = new Date(`${iso}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + 1);
	return d.toISOString().slice(0, 10);
}

/**
 * The timed services on `date`: both services of each regular row, or with `rota` only the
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
		// Photo and Video cover both services, so the day runs until the later one is over.
		const names: ServiceName[] = rota
			? jobsOf(r, rota).flatMap((j) =>
					j.service === 'Both services' ? (['Traditional', 'Contemporary'] as const) : [j.service]
				)
			: NAMES;
		for (const name of names) {
			const time = serviceTime(setup, name, date, r.special);
			if (time) out.set(name, time);
		}
	}
	return [...out].map(([name, time]) => ({ name, time }));
}

/** Today's date on the church clock, or the next day once all of `services` (today's) are over. */
export function currentServiceDay(now: Date, services: ServiceLike[]): string {
	const { date } = churchClock(now);
	return servicesOver(now, { isoDate: date, services }) ? nextDay(date) : date;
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
