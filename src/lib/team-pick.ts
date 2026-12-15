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

/** `deskOf` for a caller that wants null (a form field to refuse with a 400) instead of a throw. */
export function deskOrNull(team: unknown): LeaderTeam | null {
	return isBuiltInTeam(team) ? deskOf(team) : null;
}
