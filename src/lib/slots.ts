// Seats (docs/FLEXIBLE-SERVICES-PLAN.md step 5): who can be on the rota is no longer the six fixed
// jobs. A slot key is the permanent id of one seat on one date. The six old keys (tradStream ...
// contPro) and Photo and Video stay as they are, and each means seat 1 of its job. Every other seat
// is `<part>:<job key>:<number>`: `trad:camera:2`, `cont:<new job>:1`, `day:photo:2`,
// `svc1a2b3c:sound:1` (a service added in the hub).
// A date has a seat only when it has a row for it: '' is needed, a name is filled, '—' is not
// needed (a legacy seat still shows, an extra seat is hidden). Pure, no bindings.
import {
	addedServices,
	catalog,
	jobOn,
	jobRecord,
	offOn,
	roomFor,
	serviceIdOf,
	serviceKeyOf,
	type DateChange,
	type Job,
	type ServiceKey,
	type TypeJob
} from './catalog.js';
import {
	CREATIVE_SLOT_KEYS,
	isCreativeSlot,
	NOT_NEEDED,
	SERVICE_SLOT_KEYS,
	SLOT_KEYS,
	type FixedSlotKey,
	type SeatKey,
	type ServiceSlotKey,
	type SlotKey,
	type Slots
} from './rota-types.js';
import { byServiceTime, inTimeOrder } from './service-sort.js';
import type { ServiceName } from './team.js';
import { isDesk, seatTeamOf, type SeatTeam } from './team-pick.js';

/** Which service a seat belongs to (a service type's key); `day` is one person for the whole date. */
export type SeatPart = ServiceKey | 'day';

/** Seats of one job on one date or type. */
export const SEAT_MAX = 9;

export interface SeatInfo {
	slot: SlotKey;
	part: SeatPart;
	/** The job's permanent key in the catalogue (`sound`, `pro`, or a new job's id). */
	job: string;
	seat: number;
}

const FIXED: Record<FixedSlotKey, readonly [SeatPart, string]> = {
	tradStream: ['trad', 'stream'],
	tradSound: ['trad', 'sound'],
	tradPro: ['trad', 'pro'],
	tradCamera: ['trad', 'camera'],
	contSound: ['cont', 'sound'],
	contPro: ['cont', 'pro'],
	photo: ['day', 'photo'],
	video: ['day', 'video']
};

const isFixed = (k: string): k is FixedSlotKey => Object.hasOwn(FIXED, k);

const SEAT = /^(trad|cont|day|svc[0-9a-f]{6}):([A-Za-z0-9_-]{1,40}):([1-9])$/;

/** The key of seat `seat` of a job: the old key where that pair had one, else `part:job:seat`. */
export function slotKeyFor(part: SeatPart, job: string, seat = 1): SlotKey {
	if (seat === 1)
		for (const k of SLOT_KEYS) {
			if (FIXED[k][0] === part && FIXED[k][1] === job) return k;
		}
	return `${part}:${job}:${seat}` as SeatKey;
}

/** What a key means, or null when it is not a seat. A second spelling of an old key is refused. */
export function parseSlot(key: string): SeatInfo | null {
	if (isFixed(key)) return { slot: key, part: FIXED[key][0], job: FIXED[key][1], seat: 1 };
	const m = SEAT.exec(key);
	if (!m) return null;
	const [, part, job, n] = m;
	const seat = Number(n);
	if (slotKeyFor(part as SeatPart, job, seat) !== key) return null;
	return { slot: key as SlotKey, part: part as SeatPart, job, seat };
}

export const isSlotKey = (v: unknown): v is SlotKey => typeof v === 'string' && !!parseSlot(v);

/** A seat written `part:job:seat`, so not one of the eight old keys. */
export const isExtraSlot = (k: string): boolean => !isFixed(k) && !!parseSlot(k);

/**
 * The team whose job a seat is. A key that is no seat has always read as AV's. A seat of a team
 * added in the hub answers with that team's key, which is neither desk. A job the catalogue does not
 * hold is nobody's (`NO_TEAM`), never AV's: jobs are retired, not deleted, so it means the
 * catalogue was not read, and the job may be another team's. Left out beats told to the wrong people.
 */
export function slotTeam(key: string): SeatTeam {
	const s = parseSlot(key);
	if (!s) return 'av';
	const team = jobRecord(s.job)?.team;
	return team === undefined ? NO_TEAM : seatTeamOf(team);
}

/** Not a key a team can have (`TEAM_KEY`, team-pick.ts), so no leader's access matches it. */
export const NO_TEAM = '?';

/**
 * A seat of a team added in the hub. No list below holds one: `allSlots`, `extraSlots`,
 * `slotsHeld` and the rest are AV's and Creative's, as every reader of them expects. A row keeps
 * these apart (`teamSlots`), and only `teamSeats` and `everySeat` read them.
 */
export const isTeamSeat = (key: string): boolean => !isDesk(slotTeam(key));

/** The job key a seat is trained against. */
export const trainingJobOf = (key: string): string => parseSlot(key)?.job ?? key;

/**
 * An empty seat that means "someone is needed". Photo and Video never do (an empty one is just
 * nobody doing it); every other seat does, a second Photo included.
 */
export const isGap = (key: string, value: string | undefined): boolean =>
	value === '' && !isCreativeSlot(key);

/** The stored order: the first two services, then added ones in the leaders' order, then the
 *  whole date. Rows, stored strings and the draft use it; people read `bySlotOn`. */
function partRank(part: SeatPart): number {
	if (part === 'trad') return 0;
	if (part === 'cont') return 1;
	if (part === 'day') return 99;
	const at = catalog().types.findIndex((t) => t.key === part);
	return 2 + (at < 0 ? 90 : at);
}

/** The old column order first (Stream, Sound, ProPresenter, Camera), then the catalogue's order. */
function jobRank(job: string): number {
	const old = ['stream', 'sound', 'pro', 'camera', 'photo', 'video'].indexOf(job);
	if (old >= 0) return old;
	const at = catalog().jobs.findIndex((j) => j.key === job);
	return 6 + (at < 0 ? 999 : at);
}

/** Order for any list of seats: service, then job, then seat number. */
export function bySlot(a: string, b: string): number {
	const x = parseSlot(a);
	const y = parseSlot(b);
	if (!x || !y) return x ? -1 : y ? 1 : a.localeCompare(b);
	return (
		partRank(x.part) - partRank(y.part) ||
		x.part.localeCompare(y.part) ||
		jobRank(x.job) - jobRank(y.job) ||
		x.job.localeCompare(y.job) ||
		x.seat - y.seat
	);
}

/** The same list as a person reads it on a date: the earliest service first (service-sort.ts). */
export function bySlotOn(date: string): (a: string, b: string) => number {
	const byTime = byServiceTime(date);
	return (a, b) => {
		const x = parseSlot(a)?.part;
		const y = parseSlot(b)?.part;
		if (!x || !y || x === y) return bySlot(a, b);
		// The whole date comes after its services, as in the stored order.
		if (x === 'day' || y === 'day') return x === 'day' ? 1 : -1;
		return byTime(serviceIdOf(x), serviceIdOf(y)) || bySlot(a, b);
	};
}

/** The stored order, or a date's own when one is given. */
const order = (date?: string) => (date ? bySlotOn(date) : bySlot);

type SlotsLike = Partial<Record<SlotKey, string>> | Slots;

const shownExtras = (slots: SlotsLike): SlotKey[] =>
	(Object.keys(slots) as SlotKey[])
		.filter((k) => isExtraSlot(k) && (slots as Record<string, string>)[k] !== NOT_NEEDED)
		.sort(bySlot);

/** The extra AV and Creative seats a row has (not one marked not needed), in order. */
export const extraSlots = (slots: SlotsLike): SlotKey[] =>
	shownExtras(slots).filter((k) => !isTeamSeat(k));

/** Whether a seat's job has been retired (an unknown job never has). */
const retiredSeat = (key: string): boolean => {
	const s = parseSlot(key);
	return !!s && !!jobRecord(s.job)?.retired;
};

/**
 * An old seat that still shows on a row: always, unless its job is retired and the row has it as
 * not needed (which is how a date after the retiring reads, `hideRetiredSeats`). So a past date
 * keeps a retired job's seat with its name in it.
 */
const oldSeatShown = (slots: SlotsLike, key: string): boolean =>
	!retiredSeat(key) || (slots as Record<string, string | undefined>)[key] !== NOT_NEEDED;

/**
 * The seats at a service (or added to the date): the old six, then the extras, in the stored order.
 * Give the row's date wherever a person reads the list: then the earliest service comes first. The
 * same goes for every list below that takes a date.
 */
export function serviceSlots(slots: SlotsLike, date?: string): SlotKey[] {
	return [...SERVICE_SLOT_KEYS.filter((k) => oldSeatShown(slots, k)), ...extraSlots(slots)].sort(
		order(date)
	);
}

/** Every AV and Creative seat of a row, Photo and Video included. */
export function allSlots(slots: SlotsLike, date?: string): SlotKey[] {
	return [
		...[...SERVICE_SLOT_KEYS, ...CREATIVE_SLOT_KEYS].filter((k) => oldSeatShown(slots, k)),
		...extraSlots(slots)
	].sort(order(date));
}

/** A row with the places of the teams added in the hub beside its own (`Service.teamSlots`). */
export interface WithTeamSeats {
	slots: SlotsLike;
	teamSlots?: SlotsLike;
}

/** The seats a row has of the teams added in the hub, or of one of them. */
export const teamSeats = (
	row: Pick<WithTeamSeats, 'teamSlots'>,
	team?: string,
	date?: string
): SlotKey[] =>
	shownExtras(row.teamSlots ?? {})
		.filter((k) => !team || slotTeam(k) === team)
		.sort(order(date));

/** Every seat of a row whichever team's: for the few places that show or count them all. */
export const everySeat = (row: WithTeamSeats, date?: string): SlotKey[] =>
	[...allSlots(row.slots), ...teamSeats(row)].sort(order(date));

/** Who is in a seat, whichever team's. */
export const personIn = (row: WithTeamSeats, key: SlotKey): string | undefined =>
	(row.slots as Record<string, string>)[key] ?? (row.teamSlots as Record<string, string>)?.[key];

/** Seats as the tables hold them, parted into a row's own and the added teams'. */
export function partSeats(seats: Iterable<readonly [string, string]>): {
	slots: Record<string, string>;
	teamSlots?: Record<string, string>;
} {
	const slots: Record<string, string> = {};
	const team: Record<string, string> = {};
	for (const [k, who] of seats) (isTeamSeat(k) ? team : slots)[k] = who;
	return Object.keys(team).length ? { slots, teamSlots: team } : { slots };
}

/** The columns a board of several rows needs: the old six, then any extra seat one of them has. One
 *  order for the whole board, so a leader's columns never move: the date's given (the first shown). */
export function boardSlots(rows: readonly { slots: SlotsLike }[], date?: string): SlotKey[] {
	const all = new Set<SlotKey>(
		SERVICE_SLOT_KEYS.filter((k) => !retiredSeat(k) || rows.some((r) => oldSeatShown(r.slots, k)))
	);
	for (const r of rows) for (const k of extraSlots(r.slots)) all.add(k);
	return [...all].sort(order(date));
}

/**
 * Take a retired job's seats off every date after the day it was retired, in place, by reading
 * them as not needed (`NOT_NEEDED`), so no screen, count, email or reminder sees them. Only the
 * rota mirror is changed: the stored seats stay, so "Bring back" puts every one of them back.
 * Dates up to the retiring keep the job as it was.
 */
export function hideRetiredSeats(
	rows: readonly ({ date: string } & WithTeamSeats)[],
	jobs: readonly Job[]
): number {
	const gone = jobs.filter((j) => j.retired);
	if (!gone.length) return 0;
	let hidden = 0;
	for (const r of rows)
		for (const slots of [r.slots, r.teamSlots ?? {}] as Record<string, string | undefined>[])
			for (const k of Object.keys(slots)) {
				const s = parseSlot(k);
				if (!s || slots[k] === NOT_NEEDED || jobOn(s.job, r.date, gone)) continue;
				slots[k] = NOT_NEEDED;
				hidden++;
			}
	return hidden;
}

/**
 * A service deleted from one date (service-acts.ts) leaves the rota: its seats read as not needed
 * and a date with no service left is not there at all. Like a retired job's, only the mirror is
 * changed: the stored seats stay, so bringing it back puts every person back. Returns what is left.
 */
export function withoutDeleted<T extends { date: string; special: boolean } & WithTeamSeats>(
	rows: readonly T[],
	dated: readonly DateChange[]
): T[] {
	const off = dated.filter((x) => x.field === 'off');
	if (!off.length) return [...rows];
	return rows.filter((r) => {
		const gone = new Set(
			r.special ? [] : off.filter((x) => x.date === r.date.slice(0, 10)).map((x) => x.type)
		);
		if (!gone.size) return true;
		for (const slots of [r.slots, r.teamSlots ?? {}] as Record<string, string | undefined>[])
			for (const k of Object.keys(slots))
				if (gone.has(parseSlot(k)?.part ?? '')) slots[k] = NOT_NEEDED;
		return storedServices(r.slots).some((id) => !gone.has(serviceKeyOf(id)));
	});
}

/** The services a row's seats make, whatever was deleted from its date, in the stored order. */
export function storedServices(slots: SlotsLike): ServiceName[] {
	const has = new Set<ServiceName>(extraSlots(slots).map((k) => serviceIdOf(parseSlot(k)!.part)));
	return ['Traditional', 'Contemporary', ...addedServices().filter((id) => has.has(id))];
}

/**
 * The services on a row, earliest first: the first two, and an added one when the row has a seat of
 * it that is not marked not needed. So a date from before a service began, or after it stopped, does
 * not have it, and nor does a date a leader deleted it from: a Sunday may have one service. The date
 * is asked for because of that.
 */
export function servicesOn(slots: SlotsLike, date: string): ServiceName[] {
	return inTimeOrder(
		storedServices(slots).filter((id) => !offOn(serviceKeyOf(id), date)),
		date
	);
}

/**
 * The room of a special service. It is ONE service whichever seats its jobs sit on, so it has one room:
 * its own place, else the first service's usual room, or the room of the only service it has seats of.
 */
export function specialRoom(row: {
	date?: string;
	placeId?: string | null;
	placeOther?: string | null;
	slots: SlotsLike;
}): string {
	const s = row.slots as Record<string, string | undefined>;
	const used = new Set(
		allSlots(row.slots)
			.filter((k) => s[k] !== undefined && s[k] !== NOT_NEEDED)
			.map((k) => parseSlot(k)?.part ?? '')
	);
	const seats = storedServices(row.slots);
	return roomFor(seats.find((id) => used.has(serviceKeyOf(id))) ?? seats[0], {
		...row,
		special: true
	});
}

/** The seats a person holds on a row. */
export const slotsHeld = (slots: SlotsLike, rota: string, date?: string): SlotKey[] =>
	rota ? allSlots(slots, date).filter((k) => (slots as Record<string, string>)[k] === rota) : [];

/** Every seat a new date of this type opens; no type: every type's. */
export function openSeats(list: readonly TypeJob[], type?: ServiceKey): Set<SlotKey> {
	const out = new Set<SlotKey>();
	for (const x of list) {
		if (type && x.type !== type) continue;
		for (let n = 1; n <= Math.min(x.need, SEAT_MAX); n++) out.add(slotKeyFor(x.type, x.job, n));
	}
	return out;
}

/** The lowest seat of a job that a date does not have (or has as not needed), or null when full. */
export function freeSeat(slots: SlotsLike, part: SeatPart, job: string): SlotKey | null {
	for (let n = 1; n <= SEAT_MAX; n++) {
		const key = slotKeyFor(part, job, n);
		const v = (slots as Record<string, string | undefined>)[key];
		if (v === undefined || v === NOT_NEEDED) return key;
	}
	return null;
}

export interface Coverage {
	part: SeatPart;
	job: string;
	filled: number;
	needed: number;
}

/** "Camera 1 of 3": for each job of a row, how many of its seats have someone. */
export function coverage(slots: SlotsLike, date?: string): Coverage[] {
	const out = new Map<string, Coverage>();
	for (const k of allSlots(slots, date)) {
		const v = (slots as Record<string, string | undefined>)[k];
		if (v === undefined || v === NOT_NEEDED) continue;
		const s = parseSlot(k)!;
		const at = `${s.part}:${s.job}`;
		const row = out.get(at) ?? { part: s.part, job: s.job, filled: 0, needed: 0 };
		row.needed++;
		if (v) row.filled++;
		out.set(at, row);
	}
	return [...out.values()];
}

export type { ServiceSlotKey };

/** Whether a place belongs to a usual service that has been deleted from that date. */
export const seatGone = (slot: string, row: { date: string; special: unknown }): boolean => {
	const part = String(row.special) === '1' || row.special === true ? '' : parseSlot(slot)?.part;
	return !!part && part !== 'day' && offOn(part, row.date);
};
