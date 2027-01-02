// "Remind" on the service page and in Many weeks: a leader asks the people who have not answered to
// do it, one of them or several (docs/FEATURE-RULES.md "Service page"). The press stores one row a
// person in `service_nudge_people` (one a day each, enforced by the key, so two presses at once make
// one) and nothing else: who still has not answered is worked out on read, so a person who answers
// stops showing as reminded, and nothing is emailed. Each of them gets a "Can you be there?" note in
// For you (the `nudged` source in for-you.ts) and, through the push kinds that already exist, a phone
// notice with fixed words. Friday's reminder stays the one email. Taking it back deletes the rows.
// `service_nudges` (one row for a whole team) is no longer written; its last rows are read for a week.
import { isDesk } from '#lib/team-pick.js';
import { NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { allSlots, slotTeam } from '#lib/slots.js';
import { confirmationsFor, isConfirmed } from './confirmations.js';
import { listBandServices, bandSeatStates } from './band-rota.js';
import { getService } from './db.js';

export type NudgeTeam = 'av' | 'creative' | 'band';
export const NUDGE_TEAMS: readonly NudgeTeam[] = ['av', 'creative', 'band'];

/** Person keys per team who hold a place on the row and have not said yes or no. */
export interface Unanswered {
	av: string[];
	creative: string[];
	band: string[];
}

/** The rota's people on a row who have not said yes: AV and Creative by team, in seat order. */
export function unansweredOnRow(
	row: Pick<Service, 'slots'>,
	confirms: readonly { person: string; slots: string }[]
): { av: string[]; creative: string[] } {
	const out = { av: new Set<string>(), creative: new Set<string>() };
	for (const k of allSlots(row.slots)) {
		const v = row.slots[k];
		if (!v || v === NOT_NEEDED) continue;
		const mine = confirms.find((c) => c.person === v);
		if (isConfirmed(row, v, mine)) continue;
		const team = slotTeam(k);
		if (isDesk(team)) out[team].add(v);
	}
	return { av: [...out.av], creative: [...out.creative] };
}

/** Who has not answered on one row, for each team (the band only while its rota is on). */
export async function unansweredFor(
	db: D1Database,
	row: Service,
	opts: { band: boolean }
): Promise<Unanswered> {
	const [confirms, bandServices] = await Promise.all([
		confirmationsFor(db, [row.id]),
		opts.band ? listBandServices(db, row.date, row.date) : []
	]);
	const mine = bandServices.filter((s) => s.serviceId === row.id && s.needed);
	const states = mine.length ? await bandSeatStates(db, mine) : {};
	const band = new Set<string>();
	for (const s of mine)
		for (const x of s.seats) {
			if (!x.person) continue;
			const said = states[`${s.key}|${x.positionId}|${x.seat}`];
			if (said === 'confirmed' || said === 'cant') continue;
			band.add(x.person);
		}
	return { ...unansweredOnRow(row, confirms), band: [...band] };
}

/** "9:40 am" in church time. */
export function clockWords(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	return new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/New_York',
		hour: 'numeric',
		minute: '2-digit'
	})
		.format(d)
		.replace(' AM', ' am')
		.replace(' PM', ' pm');
}

/** A row that was for the whole team (before migration 0254) stands under this name. */
const WHOLE_TEAM = '';

/** When each person was reminded today: `<row id>|<team>` to person to the time. */
export async function nudgedToday(
	db: D1Database,
	rowIds: readonly string[],
	today: string
): Promise<Map<string, Map<string, string>>> {
	const out = new Map<string, Map<string, string>>();
	if (!rowIds.length) return out;
	const { results } = await db
		.prepare(
			`SELECT service_id, team, person, at FROM service_nudge_people
			 WHERE day = ?1 AND service_id IN (SELECT value FROM json_each(?2))
			 UNION ALL
			 SELECT service_id, team, '${WHOLE_TEAM}', at FROM service_nudges
			 WHERE day = ?1 AND service_id IN (SELECT value FROM json_each(?2))`
		)
		.bind(today, JSON.stringify(rowIds))
		.all<{ service_id: string; team: string; person: string; at: string }>();
	for (const r of results) {
		const key = `${r.service_id}|${r.team}`;
		if (!out.has(key)) out.set(key, new Map());
		out.get(key)!.set(r.person, r.at);
	}
	return out;
}

/** When one person was reminded today, by name or with their whole team. */
export const remindedAt = (
	today: ReadonlyMap<string, string> | undefined,
	person: string
): string => today?.get(person) ?? today?.get(WHOLE_TEAM) ?? '';

export type NudgeOutcome =
	{ ok: true; people: string[]; at: string } | { ok: false; reason: 'today' | 'gone'; at: string };

/**
 * Remind some of a team's people (`people`), or all who have not answered: one row a day each.
 * Somebody who has answered, or has no place, is left out; somebody reminded already today is too,
 * and when that is everybody it is refused with the time of it. The unique key settles two presses
 * at once. Returns who was reminded, so the caller can send each one their phone notice, and the
 * time, which is what takes the same press back. With nobody left to remind it stores nothing.
 */
export async function recordNudge(
	db: D1Database,
	i: {
		rowId: string;
		team: NudgeTeam;
		by: string;
		today: string;
		now?: Date;
		band: boolean;
		people?: readonly string[];
	}
): Promise<NudgeOutcome> {
	const now = (i.now ?? new Date()).toISOString();
	const row = await getService(db, i.rowId);
	if (!row) return { ok: false, reason: 'gone', at: '' };
	const [waiting, already] = await Promise.all([
		unansweredFor(db, row, { band: i.band }),
		nudgedToday(db, [i.rowId], i.today)
	]);
	const left = waiting[i.team].filter((p) => !i.people || i.people.includes(p));
	if (!left.length) return { ok: true, people: [], at: now };
	const before = already.get(`${i.rowId}|${i.team}`);
	const fresh = left.filter((p) => !remindedAt(before, p));
	// The time is what takes a press back, so a second press is always a moment after the last one.
	const last = [...(before?.values() ?? [])].reduce((a, b) => (b > a ? b : a), '');
	const at = last >= now ? new Date(Date.parse(last) + 1).toISOString() : now;
	const { results } = fresh.length
		? await db
				.prepare(
					`INSERT OR IGNORE INTO service_nudge_people (service_id, team, person, day, by_person, at)
					 SELECT ?1, ?2, value, ?3, ?4, ?5 FROM json_each(?6) RETURNING person`
				)
				.bind(i.rowId, i.team, i.today, i.by, at, JSON.stringify(fresh))
				.all<{ person: string }>()
		: { results: [] };
	if (!results.length)
		return { ok: false, reason: 'today', at: remindedAt(before, left[0]) || now };
	return { ok: true, people: results.map((r) => r.person), at };
}

/** Undo of one press: that leader's own rows from that moment, and how many there were. */
export async function takeBackNudge(
	db: D1Database,
	i: { rowId: string; team: NudgeTeam; by: string; at: string }
): Promise<number> {
	const { results } = await db
		.prepare(
			`DELETE FROM service_nudge_people
			 WHERE service_id = ?1 AND team = ?2 AND by_person = ?3 AND at = ?4 RETURNING person`
		)
		.bind(i.rowId, i.team, i.by, i.at)
		.all();
	return results.length;
}

/** A recent reminder: the notes in For you last this many days, and never past the service's own date. */
export const NUDGE_DAYS = 7;

export interface MyNudge {
	rowId: string;
	team: NudgeTeam;
	/** Who it was for; '' is the whole team (a row from before migration 0254). */
	person: string;
	at: string;
	/** The church day it was pressed: a reminder on a later day is a new note, not a read one. */
	day: string;
}

/**
 * The reminders that may concern one person (`names`: what the schedule and the band call them):
 * service rows from `today` on, of the last week, the newest for each team. Whether the person still
 * has not answered is checked by the caller, row by row.
 */
export async function recentNudges(
	db: D1Database,
	today: string,
	since: string,
	names: readonly string[]
): Promise<MyNudge[]> {
	const { results } = await db
		.prepare(
			`SELECT n.service_id AS rowId, n.team, n.person, n.day, MAX(n.at) AS at
			 FROM (SELECT service_id, team, person, day, at FROM service_nudge_people
			       WHERE person IN (SELECT value FROM json_each(?3)) AND at >= ?2
			       UNION ALL
			       SELECT service_id, team, '${WHOLE_TEAM}', day, at FROM service_nudges WHERE at >= ?2) n
			 JOIN services s ON s.id = n.service_id
			 WHERE s.date >= ?1 GROUP BY n.service_id, n.team ORDER BY at DESC LIMIT 40`
		)
		.bind(today, since, JSON.stringify(names))
		.all<MyNudge>();
	return results.filter((r) => NUDGE_TEAMS.includes(r.team));
}
