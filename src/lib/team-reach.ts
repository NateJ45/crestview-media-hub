// Whose things a person reaches through a capability (docs/TEAMS-AS-DATA-AUDIT.md "What a hub-added
// team can and cannot do today"). Some leader pages hold every team's things in one list (the
// services, the events, All content) and were opened by leading AV, Creative or Worship. A leader of
// a team added in the hub holds the same capability through that team's features, and reaches only
// their own team's things with it. Pure, no database: the load, the action and the menu ask this.
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import { leadsSeats } from '#lib/team-features.js';
import { activeTeamIds, isBuiltInTeam, parseTeamRole, type TeamId } from '#lib/teams.js';

type Roles = readonly AnyRole[] | AnyRole | null | undefined;

const listOf = (roles: Roles): readonly AnyRole[] =>
	!roles ? [] : typeof roles === 'string' ? [roles] : roles;

/** The hub-added team a role belongs to, or null (a base role, a grant, one of the four teams). */
const addedTeam = (role: AnyRole): TeamId | null => {
	const t = parseTeamRole(role)?.team;
	return t && !isBuiltInTeam(t) ? t : null;
};

/** The roles without any from a team added in the hub: what the person held before such a team. */
export const withoutAddedTeams = (roles: Roles): AnyRole[] =>
	listOf(roles).filter((r) => !addedTeam(r));

/**
 * 'all' when the person would hold the capability without any hub-added team (everyone it was opened
 * to before teams were data: nothing changes for them), else the hub-added teams that give it. An
 * empty list: they do not hold it.
 */
export function teamReach(roles: Roles, cap: Capability): 'all' | TeamId[] {
	const list = listOf(roles);
	const rest = withoutAddedTeams(roles);
	if (rest.length && can(rest, cap)) return 'all';
	if (!can(list, cap)) return [];
	const own = list.flatMap((r) => {
		const t = addedTeam(r);
		return t && can([r], cap) ? [t] : [];
	});
	return [...new Set(own)];
}

/** Holds the capability for every team's things, not only for a team added in the hub. */
export const reachesAll = (roles: Roles, cap: Capability): boolean =>
	teamReach(roles, cap) === 'all';

/** The teams added in the hub that have a job list: in use, with the Rota feature on. */
export const addedJobTeams = (): TeamId[] =>
	activeTeamIds().filter((t) => !isBuiltInTeam(t) && leadsSeats(t));

/** A team with a job list on Rota setup: AV, Creative and Worship, and `addedJobTeams`. */
export const hasJobList = (team: string): boolean =>
	['av', 'creative', 'worship'].includes(team) || addedJobTeams().includes(team);
