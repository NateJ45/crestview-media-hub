// "Ask everyone who has not answered" on the service page's team menu (docs/SERVICE-PAGE-PLAN.md
// section 5, docs/FEATURE-RULES.md "Service page"). The press stores one row in `service_nudges`
// (one a day per team and service row, enforced by the key, so two presses at once make one) and
// nothing else: who still has not answered is worked out on read, so a person who answers stops
// showing as asked, and nothing is emailed. Each of those people gets a "Can you be there?" note in
// For you (the `nudged` source in for-you.ts) and, through the push kinds that already exist, a
// phone notice with fixed words. Friday's reminder stays the one email.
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

/** When each `<row id>|<team>` was last asked today, for the menu's "Asked at 9:40 am". */
export async function nudgedToday(
	db: D1Database,
	rowIds: readonly string[],
	today: string
): Promise<Map<string, string>> {
	if (!rowIds.length) return new Map();
	const { results } = await db
		.prepare(
			`SELECT service_id, team, at FROM service_nudges
			 WHERE day = ? AND service_id IN (SELECT value FROM json_each(?))`
		)
		.bind(today, JSON.stringify(rowIds))
		.all<{ service_id: string; team: string; at: string }>();
	return new Map(results.map((r) => [`${r.service_id}|${r.team}`, r.at]));
}

export type NudgeOutcome =
	{ ok: true; people: string[]; at: string } | { ok: false; reason: 'today' | 'gone'; at: string };

/**
 * Press the button: one row a day per team and service row. Refused (with the time of the first
 * press) when the team was asked already today; the unique key settles two presses at once. Returns
 * the people who have not answered, so the caller can send each one their phone notice. A press
 * when nobody is left to ask stores nothing and asks nobody.
 */
export async function recordNudge(
	db: D1Database,
	i: { rowId: string; team: NudgeTeam; by: string; today: string; now?: Date; band: boolean }
): Promise<NudgeOutcome> {
	const now = (i.now ?? new Date()).toISOString();
	const row = await getService(db, i.rowId);
	if (!row) return { ok: false, reason: 'gone', at: '' };
	const left = (await unansweredFor(db, row, { band: i.band }))[i.team];
	if (!left.length) return { ok: true, people: [], at: now };
	const res = await db
		.prepare(
			`INSERT OR IGNORE INTO service_nudges (service_id, team, day, by_person, at)
			 VALUES (?1, ?2, ?3, ?4, ?5)`
		)
		.bind(i.rowId, i.team, i.today, i.by, now)
		.run();
	if (!(res.meta?.changes ?? 0)) {
		const was = await db
			.prepare(`SELECT at FROM service_nudges WHERE service_id = ? AND team = ? AND day = ?`)
			.bind(i.rowId, i.team, i.today)
			.first<{ at: string }>();
		return { ok: false, reason: 'today', at: was?.at ?? '' };
	}
	return { ok: true, people: left, at: now };
}

/** A recent ask: the notes in For you last this many days, and never past the service's own date. */
export const NUDGE_DAYS = 7;

export interface MyNudge {
	rowId: string;
	team: NudgeTeam;
	at: string;
	date: string;
}

/**
 * The asks that may concern one person: service rows from `today` on that were asked in the last
 * week. Whether the person still has not answered is checked by the caller, row by row.
 */
export async function recentNudges(
	db: D1Database,
	today: string,
	since: string
): Promise<MyNudge[]> {
	const { results } = await db
		.prepare(
			`SELECT n.service_id AS id, n.team AS team, MAX(n.at) AS at, s.date AS date
			 FROM service_nudges n JOIN services s ON s.id = n.service_id
			 WHERE s.date >= ? AND n.at >= ? GROUP BY n.service_id, n.team ORDER BY at DESC LIMIT 40`
		)
		.bind(today, since)
		.all<{ id: string; team: string; at: string; date: string }>();
	return results
		.filter((r) => (NUDGE_TEAMS as readonly string[]).includes(r.team))
		.map((r) => ({ rowId: r.id, team: r.team as NudgeTeam, at: r.at, date: r.date.slice(0, 10) }));
}
