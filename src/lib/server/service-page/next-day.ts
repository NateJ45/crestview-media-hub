// Where the undated Schedule address goes (`/my/schedule/next`): the first date from today on that
// has a service or an event for anyone. Today only while something on it is still to come, so a
// weekday with nothing, or a Sunday whose services are packed down, moves on to the next date
// that has something. Null when nothing is planned at all (the route then shows the Schedule list,
// which says so calmly instead of a bare date).
import { finishedToday } from '#lib/service-day.js';
import type { Service, Setup } from '#lib/rota-types.js';
import { addDays, getMeta, servicesInRange } from '../db.js';
import { listEvents } from '../events.js';

type Row = Pick<Service, 'date' | 'special' | 'slots'>;

/** Pure: the first date that still has something, from the services and events from `today` on. */
export function firstDayWithPlans(
	today: string,
	now: Date,
	rows: Row[],
	setup: Setup | null | undefined,
	eventDates: string[]
): string | null {
	const dates = new Set<string>();
	for (const r of rows) {
		const d = r.date.slice(0, 10);
		if (d < today) continue;
		// A day whose every service is over (the clock says so) is history, not "next".
		if (d === today && finishedToday(now, r, setup)) continue;
		dates.add(d);
	}
	for (const e of eventDates) {
		const d = e.slice(0, 10);
		if (d >= today) dates.add(d);
	}
	return [...dates].sort()[0] ?? null;
}

export async function nextServiceDate(
	db: D1Database,
	today: string,
	now = new Date()
): Promise<string | null> {
	const [meta, rows, events] = await Promise.all([
		getMeta(db),
		servicesInRange(db, today, addDays(today, 400)),
		listEvents(db, { from: today }).catch(() => [])
	]);
	return firstDayWithPlans(
		today,
		now,
		rows,
		meta?.setup,
		events.map((e) => e.date)
	);
}
