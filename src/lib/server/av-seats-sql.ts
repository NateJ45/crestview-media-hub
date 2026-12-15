// Which rows of `assignments` the AV rota owns (docs/TEAMS-AS-DATA-AUDIT.md slice 6, part one). The
// table will hold other teams' seats; every reader that means "the AV rota" says so with this.
//
// It keeps every row the table held before part two: the AV seats, the second and later Photo and
// Video seats (`day:photo:2`, which have always lived here), and an old key whose job is gone. It
// leaves out the first Photo and Video (bare `photo` and `video`, the Creative rota's own since
// migration 0241, creative-rota.ts) and any seat of a job that belongs to a team added in the hub. Pure text, no bindings.
import { TEAM_IDS } from '#lib/teams.js';

const FIRST = TEAM_IDS.map((t) => `'${t}'`).join(', ');

/** The job key inside `part:job:seat`, or '' for a key with no colons. */
const jobIn = (c: string) =>
	`substr(${c}, instr(${c}, ':') + 1, max(instr(substr(${c}, instr(${c}, ':') + 1), ':') - 1, 0))`;

/** A WHERE test on a slot column (`slot`, or `a.slot` in a join). The job list is read once. */
export const avSeats = (column: 'slot' | 'a.slot' = 'slot'): string =>
	`(${column} NOT IN ('photo', 'video') AND ${jobIn(column)} NOT IN
		(SELECT key FROM jobs WHERE team NOT IN (${FIRST})))`;

/** The Creative rota's two seats, the rows creative-rota.ts owns (`creative_slots` until 0241). */
export const creativeSeats = (): string => `slot IN ('photo', 'video')`;
