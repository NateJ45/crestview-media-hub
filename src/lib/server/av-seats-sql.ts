// Which rows of `assignments` each writer owns (docs/TEAMS-AS-DATA-AUDIT.md slice 6). The Creative
// rota keeps the first Photo and Video (bare `photo` and `video`, creative-rota.ts, since migration
// 0241). Every other seat, whichever team its job is on, is read and written by av-rota.ts: the AV
// seats, a second Photo or Video, and the seats of a team added in the hub. Whose seat one is comes
// from its job (`slotTeam`), never from these tests. Pure text, no bindings.
import { TEAM_IDS } from '#lib/teams.js';

/** A WHERE test on a slot column (`slot`, or `a.slot` in a join): every seat but Creative's two. */
export const rotaSeats = (column: 'slot' | 'a.slot' = 'slot'): string =>
	`${column} NOT IN ('photo', 'video')`;

/** The job key inside `part:job:seat`, or '' for a key with no colons. */
const jobIn = (c: string) =>
	`substr(${c}, instr(${c}, ':') + 1, max(instr(substr(${c}, instr(${c}, ':') + 1), ':') - 1, 0))`;

/**
 * `rotaSeats` without the seats of a team added in the hub: for "how many of each job" (catalog.ts),
 * which opens and closes AV and Creative places and must never touch another team's.
 */
export const avSeats = (column: 'slot' | 'a.slot' = 'slot'): string =>
	`(${rotaSeats(column)} AND ${jobIn(column)} NOT IN
		(SELECT key FROM jobs WHERE team NOT IN (${TEAM_IDS.map((t) => `'${t}'`).join(', ')})))`;

/** The Creative rota's two seats, the rows creative-rota.ts owns (`creative_slots` until 0241). */
export const creativeSeats = (): string => `slot IN ('photo', 'video')`;
