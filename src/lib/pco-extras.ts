// Planning Center extras as hub events (README "Hub integrations"). Pure and import-free: readers
// for the JSON:API answers and the calm sentences built from them. Kept: position names, times,
// room names and counts. Never a person's name, notes or giving. Tested in pco-extras.spec.ts.

import { serviceName } from './catalog.js';
type Row = {
	id: string;
	attributes: Record<string, unknown>;
	relationships: Record<string, unknown>;
};

const isObj = (v: unknown): v is Record<string, unknown> =>
	!!v && typeof v === 'object' && !Array.isArray(v);

function toRow(r: unknown): Row | null {
	if (!isObj(r)) return null;
	const id = typeof r.id === 'string' ? r.id : typeof r.id === 'number' ? String(r.id) : '';
	if (!id) return null;
	return {
		id,
		attributes: isObj(r.attributes) ? r.attributes : {},
		relationships: isObj(r.relationships) ? r.relationships : {}
	};
}

/** `data` as rows (an object counts as one row); garbage gives []. */
export function dataRows(body: unknown): Row[] {
	if (!isObj(body)) return [];
	const d = body.data;
	return (Array.isArray(d) ? d : d ? [d] : []).flatMap((r) => toRow(r) ?? []);
}

/** `included` rows of one JSON:API type, by id. */
export function includedOf(body: unknown, type: string): Map<string, Row> {
	const out = new Map<string, Row>();
	if (!isObj(body) || !Array.isArray(body.included)) return out;
	for (const r of body.included) {
		if (isObj(r) && r.type === type) {
			const row = toRow(r);
			if (row) out.set(row.id, row);
		}
	}
	return out;
}

function relIds(row: Row, name: string): string[] {
	const rel = row.relationships[name];
	if (!isObj(rel)) return [];
	const d = rel.data;
	return (Array.isArray(d) ? d : d ? [d] : []).flatMap((x) =>
		isObj(x) && (typeof x.id === 'string' || typeof x.id === 'number') ? [String(x.id)] : []
	);
}

const text = (v: unknown, max = 100): string =>
	typeof v === 'string'
		? // eslint-disable-next-line no-control-regex
			v
				.replace(/[\u0000-\u001f\u007f]+/g, ' ')
				.replace(/\s+/g, ' ')
				.trim()
				.slice(0, max)
		: '';

const isoOf = (v: unknown): string =>
	typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : '';

const count = (v: unknown): number =>
	typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(Math.round(v), 100000) : 0;

// ---------------------------------------------------------------------------------------------
// Time words (church time, New York)

const TZ = 'America/New_York';

/** yyyy-mm-dd in New York for an instant. */
export function dayOf(at: string | Date): string {
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date(at));
}

/** "9:30" for an instant in New York (no am or pm, as the hub writes service times). */
export function clockOf(at: string | Date): string {
	const p = new Intl.DateTimeFormat('en-US', {
		timeZone: TZ,
		hour: 'numeric',
		minute: '2-digit',
		hour12: true
	}).format(new Date(at));
	return p.replace(/\s?[AP]M$/i, '');
}

/** "Dec 14" for a yyyy-mm-dd day. */
export function dayWords(day: string): string {
	const t = Date.parse(`${day}T12:00:00Z`);
	if (Number.isNaN(t)) return day;
	return new Intl.DateTimeFormat('en-US', {
		timeZone: 'UTC',
		month: 'short',
		day: 'numeric'
	}).format(new Date(t));
}

/** True when a yyyy-mm-dd day is a Sunday. */
export function isSunday(day: string): boolean {
	const t = Date.parse(`${day}T12:00:00Z`);
	return !Number.isNaN(t) && new Date(t).getUTCDay() === 0;
}

/** The first Sunday on or after a day. */
export function sundayFrom(day: string): string {
	const t = Date.parse(`${day}T12:00:00Z`);
	if (Number.isNaN(t)) return day;
	return new Date(t + ((7 - new Date(t).getUTCDay()) % 7) * 86400000).toISOString().slice(0, 10);
}

/** The last Sunday on or before a day. */
export function sundayBefore(day: string): string {
	const t = Date.parse(`${day}T12:00:00Z`);
	if (Number.isNaN(t)) return day;
	return new Date(t - new Date(t).getUTCDay() * 86400000).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------------------------
// (a) Plan times

export interface PlanTime {
	kind: 'service' | 'rehearsal';
	startsAt: string;
}

/** Service and rehearsal start times from a plan's plan_times answer, earliest first. */
export function readPlanTimes(body: unknown): PlanTime[] {
	return dataRows(body)
		.flatMap((r) => {
			const startsAt = isoOf(r.attributes.starts_at);
			const kind =
				r.attributes.time_type === 'rehearsal'
					? 'rehearsal'
					: r.attributes.time_type === 'service'
						? 'service'
						: null;
			return startsAt && kind ? [{ kind, startsAt } as PlanTime] : [];
		})
		.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

/** "Planning Center has Traditional at 9:30 and rehearsal at 8:45", or '' when it lists nothing. */
export function planTimesLine(service: string, times: PlanTime[]): string {
	const svc = times.filter((t) => t.kind === 'service').map((t) => clockOf(t.startsAt));
	const reh = times.filter((t) => t.kind === 'rehearsal').map((t) => clockOf(t.startsAt));
	const parts = [
		...(svc.length ? [`${serviceName(service)} at ${svc.join(' and ')}`] : []),
		...(reh.length ? [`rehearsal at ${reh.join(' and ')}`] : [])
	];
	return parts.length ? `Planning Center has ${parts.join(' and ')}` : '';
}

// ---------------------------------------------------------------------------------------------
// (b) Declines

/** Position names of team members whose status is declined ('D'). The person is never read. */
export function readDeclinedPositions(body: unknown): string[] {
	return dataRows(body).flatMap((r) => {
		if (r.attributes.status !== 'D') return [];
		const pos = text(r.attributes.team_position_name, 60) || text(r.attributes.team_name, 60);
		return [pos || 'a position'];
	});
}

export function declineLine(position: string, day: string): string {
	return `A ${position} spot for ${dayWords(day)} was declined in Planning Center. A leader may want to open the cover flow.`;
}

// ---------------------------------------------------------------------------------------------
// (c) Room bookings

export interface RoomBooking {
	title: string;
	startsAt: string;
	day: string;
	/** Resource (room) names, sorted. */
	rooms: string[];
	/** Resource ids that had no name in the answer. */
	unresolved: string[];
}

/**
 * Calendar event instances with the rooms booked. `included` may hold events, resource bookings
 * and resources; any resource with no name in it comes back in `unresolved`.
 */
export function readRoomBookings(
	body: unknown,
	extraNames: Map<string, string> = new Map()
): RoomBooking[] {
	const events = includedOf(body, 'Event');
	const bookings = includedOf(body, 'ResourceBooking');
	const resources = includedOf(body, 'Resource');
	return dataRows(body).flatMap((inst) => {
		const startsAt = isoOf(inst.attributes.starts_at);
		const eventId = relIds(inst, 'event')[0];
		const title = text(events.get(eventId ?? '')?.attributes.name, 120);
		if (!startsAt || !title) return [];
		const rooms: string[] = [];
		const unresolved: string[] = [];
		const bookingIds = new Set(relIds(inst, 'resource_bookings'));
		for (const [id, b] of bookings) {
			if (relIds(b, 'event_instance').includes(inst.id)) bookingIds.add(id);
		}
		for (const bid of bookingIds) {
			const b = bookings.get(bid);
			if (!b) continue;
			for (const rid of relIds(b, 'resource')) {
				const name = text(resources.get(rid)?.attributes.name, 60) || extraNames.get(rid) || '';
				if (name) rooms.push(name);
				else unresolved.push(rid);
			}
		}
		return [
			{ title, startsAt, day: dayOf(startsAt), rooms: [...new Set(rooms)].sort(), unresolved }
		];
	});
}

/** Resource id to name, from a resources answer. */
export function readResourceNames(body: unknown): Map<string, string> {
	const out = new Map<string, string>();
	for (const r of dataRows(body)) {
		const n = text(r.attributes.name, 60);
		if (n) out.set(r.id, n);
	}
	return out;
}

const norm = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/** The hub event on the same day whose title matches (equal, or one holds the other). */
export function matchHubEvent<E extends { id: string; title: string; date: string }>(
	booking: { title: string; day: string },
	events: E[]
): E | null {
	const t = norm(booking.title);
	if (!t) return null;
	for (const e of events) {
		if (e.date !== booking.day) continue;
		const n = norm(e.title);
		if (n && (n === t || n.includes(t) || t.includes(n))) return e;
	}
	return null;
}

export function listWords(items: string[]): string {
	if (items.length <= 1) return items[0] ?? '';
	return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export function roomLine(title: string, rooms: string[], day: string): string {
	return `Planning Center has ${title} in ${listWords(rooms)} on ${dayWords(day)}.`;
}

// ---------------------------------------------------------------------------------------------
// (d) Check-ins

export interface CheckinTime {
	startsAt: string;
	day: string;
	guests: number;
	regulars: number;
	volunteers: number;
}

/** Event times with their counts (never who). */
export function readCheckinTimes(body: unknown): CheckinTime[] {
	return dataRows(body).flatMap((r) => {
		const startsAt = isoOf(r.attributes.starts_at);
		if (!startsAt) return [];
		return [
			{
				startsAt,
				day: dayOf(startsAt),
				guests: count(r.attributes.guest_count),
				regulars: count(r.attributes.regular_count),
				volunteers: count(r.attributes.volunteer_count)
			}
		];
	});
}

export function checkinLine(
	day: string,
	t: { guests: number; regulars: number; volunteers: number }
): string {
	const total = t.guests + t.regulars + t.volunteers;
	return `Check-ins for ${dayWords(day)}: ${total} in all, ${t.regulars} regulars, ${t.guests} guests and ${t.volunteers} volunteers.`;
}
