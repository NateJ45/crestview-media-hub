// Picking an answer by team without a silent default (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 3).
// The old shape was "if Creative, else AV": a third team, or a typo, was read as AV and nothing
// said so. Two helpers replace it. `byDesk` answers for a typed desk (`LeaderTeam`) from a record
// that must name every desk, so a new desk is a compile error until its answer is written.
// `deskOf` takes a team key from outside (a form, a URL, a stored row) and refuses what is not a
// team. Pure: no D1, no clock. It decides which words or desk an answer comes from, never access.
import type { LeaderTeam } from '#lib/capabilities.js';
import { isBuiltInTeam } from '#lib/teams.js';

/** A team key that is not one of the teams. Callers on a request turn it into a refusal. */
export class UnknownTeamError extends Error {
	constructor(readonly team: unknown) {
		super(`Unknown team: ${typeof team === 'string' ? team : typeof team}`);
		this.name = 'UnknownTeamError';
	}
}

/** One answer per desk. The record names every desk, so a new one cannot be forgotten. */
export function byDesk<T>(team: LeaderTeam, answers: Record<LeaderTeam, T>): T {
	return answers[team];
}

/**
 * The Leaders desk a team key belongs to. `av` and `creative` are their own. Worship and Youth
 * social have no Leaders desk and always read as AV's here; that reading is kept on purpose and
 * said out loud. Anything else is refused with `UnknownTeamError`, never read as AV.
 */
export function deskOf(team: unknown): LeaderTeam {
	if (team === 'creative') return 'creative';
	if (isBuiltInTeam(team)) return 'av';
	throw new UnknownTeamError(team);
}

/**
 * The team a job or a seat belongs to: one of the two desks, or the key of a team added in the hub,
 * which has no desk. A reader that means one desk compares with it (`=== 'av'`), so another team's
 * seat is on neither; one that picks an answer for either desk must say what a third team gets.
 */
export type SeatTeam = LeaderTeam | (string & {});

const TEAM_KEY = /^[a-z][a-z0-9-]{0,39}$/;

/** `deskOf`, with a team added in the hub answered by its own key: never read as AV. */
export function seatTeamOf(team: unknown): SeatTeam {
	if (typeof team === 'string' && !isBuiltInTeam(team) && TEAM_KEY.test(team)) return team;
	return deskOf(team);
}

/** One of the two desks, and not a team added in the hub. */
export const isDesk = (team: unknown): team is LeaderTeam => team === 'av' || team === 'creative';

/** `deskOf` for a caller that wants null (a form field to refuse with a 400) instead of a throw. */
export function deskOrNull(team: unknown): LeaderTeam | null {
	return isBuiltInTeam(team) ? deskOf(team) : null;
}
