// A service of today as it is about to be called: its rota row, its time, who is on and its order.
// The order is the one the service page shows (`orderViews`), so a special service is called from its
// own or not at all: it never borrows Contemporary's or Traditional's.
import type { ServiceOrder } from '#lib/content/order.js';
import { SPECIAL_SERVICE } from '#lib/catalog.js';
import { specialName } from '#lib/service-words.js';
import { editorKey } from '#lib/service-order-edit.js';
import { timeIn } from '#lib/special-services.js';
import type { ServiceName } from '#lib/team.js';
import { servicesInRange, todayIso } from './db.js';
import { orderViews } from './service-page/order.js';
import { loadOrder } from './team-order.js';
import {
	loadThisSunday,
	type TeamMember,
	type TeamRow,
	type ThisSundayData
} from './team-sundays.js';

/** One service that can be called: an ordinary row holds one for each service, a special row one. */
export interface RunTarget {
	/** `editorKey`: the row and the service, so two services on one date are never mixed up. */
	key: string;
	serviceId: string;
	/** A service's id, or `special`. */
	service: ServiceName;
	/** A special service's own name with its time; '' for the others. */
	name: string;
	time: string | null;
	special: boolean;
	members: TeamMember[];
	/** The rota services whose seats are on it (a special service's seats wear the usual names). */
	seats: ServiceName[];
}

/** A special service's name and time: "Christmas Eve, 5:00 pm". Two on one date are told apart. */
export function specialRunName(note: string): string {
	const time = timeIn(note);
	const name = specialName(note);
	return time && !timeIn(name) ? `${name}, ${time}` : name;
}

/** Every service on these rows that can be called, in the boards' order. Pure. */
export function runTargets(rows: readonly TeamRow[]): RunTarget[] {
	return rows.flatMap((row): RunTarget[] =>
		row.special
			? row.groups.length
				? [
						{
							key: editorKey(row.id, SPECIAL_SERVICE),
							serviceId: row.id,
							service: SPECIAL_SERVICE,
							name: specialRunName(row.note),
							time: timeIn(row.note) || null,
							special: true,
							members: row.groups.flatMap((g) => g.members),
							seats: row.groups.map((g) => g.service)
						}
					]
				: []
			: row.groups.map((g) => ({
					key: editorKey(row.id, g.service),
					serviceId: row.id,
					service: g.service,
					name: '',
					time: g.time,
					special: false,
					members: g.members,
					seats: [g.service]
				}))
	);
}

/**
 * The one a screen asked for: by its key, or by a service's id alone (a tab left open on the version
 * before keys). An id means the ordinary service of that name; only when the day has none does it
 * mean the special service with those seats, and then only when there is just one. Pure.
 */
export function pickTarget(targets: readonly RunTarget[], pick: string): RunTarget | null {
	const own = targets.find((t) => t.key === pick || (!t.special && t.service === pick));
	if (own) return own;
	const specials = targets.filter((t) => t.special);
	const named = specials.filter((t) => t.service === pick || t.seats.includes(pick));
	return specials.length === 1 && named.length === 1 ? named[0] : null;
}

export interface PlannedSeats extends RunTarget {
	date: string;
	team: ThisSundayData;
}

/** The service on today's rota with its people, or null: nothing today, or not that service. */
export async function plannedSeats(
	db: D1Database,
	rota: string,
	pick: string,
	now = new Date()
): Promise<PlannedSeats | null> {
	const today = todayIso(now);
	const team = await loadThisSunday(db, rota, today);
	if (team.date !== today) return null;
	const t = pickTarget(runTargets(team.rows), pick);
	return t && { ...t, date: today, team };
}

export interface PlannedService extends RunTarget {
	date: string;
	/** Null: nobody has planned one, and there is no usual one. */
	order: ServiceOrder | null;
}

/** The same with its order, as the service page shows it. */
export async function plannedService(
	db: D1Database,
	rota: string,
	pick: string,
	now = new Date()
): Promise<PlannedService | null> {
	const seats = await plannedSeats(db, rota, pick, now);
	if (!seats) return null;
	const { team, ...t } = seats;
	const [o, rows] = await Promise.all([
		loadOrder(db, rota, t.date, team),
		servicesInRange(db, t.date, t.date)
	]);
	// Copied into the run when it starts (live_runs.order_json): editing an order later never changes
	// a run already going, only the next one.
	const view = (await orderViews(db, o, team, { rows, date: t.date })).find((v) => v.key === t.key);
	return { ...t, order: view?.order ?? null };
}
