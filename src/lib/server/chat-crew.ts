// Sunday crew rooms on the server (team chat step 3, docs/REFERENCE.md "Team chat"): what the rota mirror
// says about one service's crew room, worked out on every read. Reads the mirror (services,
// Setup) and the hand-backs (`declines`) only; never a chat table (src/lib/server/chat.ts is the
// only module that touches those) and never writes. Phases come only from `crewRoomPhase`.
//
// Never: who handed a job back, who took it, anyone outside the service's own slots.
import {
	coverLines,
	crewOf,
	crewRoomId,
	crewTitle,
	parseCrewRoom,
	serviceJobs,
	type CoverLine
} from '#lib/chat-crew.js';
import type { Service, Setup, Slots } from '#lib/rota-types.js';
import { crewRoomPhase, crewWindow, type CrewPhase } from '#lib/service-day.js';
import { servicesOn } from '#lib/slots.js';
import { serviceTime, timeMinutes, type ServiceName } from '#lib/team.js';
import { getMeta, servicesInRange } from './db.js';

export interface CrewFacts {
	roomId: string;
	date: string;
	service: ServiceName;
	/** The Schedule row (services.id), for the offer path. */
	serviceId: string;
	title: string;
	/** "9:30", or null when Setup has no time for this service. */
	time: string | null;
	phase: CrewPhase;
	/** Rota names in this service's slots, plus Photo and Video. Never leaves the server. */
	crew: string[];
	/** The row's slots, for the cover lines. Never leaves the server. */
	slots: Slots;
}

function factsFor(row: Service, service: ServiceName, setup: Setup | null, now: Date): CrewFacts {
	const date = row.date.slice(0, 10);
	const time = serviceTime(setup, service, date, false);
	return {
		roomId: crewRoomId(date, service),
		date,
		service,
		serviceId: row.id,
		title: crewTitle(service, date),
		time,
		phase: crewRoomPhase(now, date, time ? [{ name: service, time }] : []),
		crew: crewOf(row.slots, service),
		slots: row.slots
	};
}

/** The regular (not special) Schedule row on a date: crew rooms are for its usual services. */
const regular = (rows: Service[], date: string) =>
	rows.find((r) => !r.special && r.date.slice(0, 10) === date) ?? null;

/** One crew room's facts, or null when the id names no regular service row in the mirror. */
export async function crewFacts(
	db: D1Database,
	roomId: string,
	now = new Date()
): Promise<CrewFacts | null> {
	const p = parseCrewRoom(roomId);
	if (!p) return null;
	const [rows, meta] = await Promise.all([servicesInRange(db, p.date, p.date), getMeta(db)]);
	const row = regular(rows, p.date);
	return row && servicesOn(row.slots, p.date).includes(p.service)
		? factsFor(row, p.service, meta?.setup ?? null, now)
		: null;
}

/**
 * Many crew rooms' facts at once (search and the leaders' oversight view), from ONE read of the
 * mirror over the dates the ids name. Ids that name no regular service row are left out.
 */
export async function crewFactsMany(
	db: D1Database,
	roomIds: readonly string[],
	now = new Date()
): Promise<Map<string, CrewFacts>> {
	const out = new Map<string, CrewFacts>();
	const parsed: { id: string; date: string; service: ServiceName }[] = [];
	for (const id of roomIds) {
		const p = parseCrewRoom(id);
		if (p) parsed.push({ id, ...p });
	}
	if (!parsed.length) return out;
	const dates = parsed.map((x) => x.date).sort();
	const [rows, meta] = await Promise.all([
		servicesInRange(db, dates[0], dates[dates.length - 1]),
		getMeta(db)
	]);
	for (const x of parsed) {
		const row = regular(rows, x.date);
		if (row && servicesOn(row.slots, x.date).includes(x.service))
			out.set(x.id, factsFor(row, x.service, meta?.setup ?? null, now));
	}
	return out;
}

/**
 * Every crew room that is open or read only right now (from the Wednesday before to the
 * Wednesday after), soonest first. Archived and not-yet-open rooms are left out.
 */
export async function crewRoomsNow(db: D1Database, now = new Date()): Promise<CrewFacts[]> {
	const w = crewWindow(now);
	const [rows, meta] = await Promise.all([servicesInRange(db, w.from, w.to), getMeta(db)]);
	const out: CrewFacts[] = [];
	const seen = new Set<string>();
	for (const row of rows) {
		const date = row.date.slice(0, 10);
		if (row.special || seen.has(date)) continue;
		seen.add(date);
		for (const s of servicesOn(row.slots, date)) {
			const f = factsFor(row, s, meta?.setup ?? null, now);
			if (f.phase === 'open' || f.phase === 'over') out.push(f);
		}
	}
	// Soonest first: by date, then by start time (a missing time sorts last).
	const start = (f: CrewFacts) => (f.time ? (timeMinutes(f.time) ?? 9999) : 9999);
	return out.sort((a, b) => a.date.localeCompare(b.date) || start(a) - start(b));
}

/**
 * The calm lines for a crew room: open jobs, and jobs handed back ("I can't make it") that are
 * held again. Derived from the mirror and `declines` on every read, so a filled slot turns into
 * "covered" by itself. Names nobody.
 */
export async function crewCoverLines(db: D1Database, f: CrewFacts): Promise<CoverLine[]> {
	const keys = serviceJobs(f.service, f.slots);
	const { results } = await db
		.prepare(
			`SELECT DISTINCT slot FROM declines
			 WHERE service_id = ? AND slot IN (SELECT value FROM json_each(?))`
		)
		.bind(f.serviceId, JSON.stringify(keys))
		.all<{ slot: string }>();
	return coverLines(f.slots, f.service, f.date, new Set(results.map((r) => r.slot)));
}
