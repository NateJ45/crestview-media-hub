// The teams on the People page (docs/REFERENCE.md "Profiles and team directory"): every team comes
// in the same shape, and what a leader may change there is cut to the teams that are theirs. Who is
// on the four first teams shows to everyone with the directory, as it always has. Who is on a team
// added in the hub shows only to that team's leaders and admins, who already see it on "Your team"
// and Roles.
import { can, type AnyRole } from '#lib/capabilities.js';
import { hasJobList } from '#lib/team-reach.js';
import type { PeopleTeam } from '#lib/profiles.js';
import {
	activeTeamIds,
	derivedSince,
	eachService,
	isBuiltInTeam,
	leadTeamsOf,
	mayManageTeamMember,
	type TeamId
} from '#lib/teams.js';
import { listPeople, listTraining, servicesInRange, todayIso } from './db.js';
import { listTeamMembers } from './team-members.js';
import { leadPeoplePick } from './teams-screen.js';

type Roles = readonly AnyRole[];

/** The teams added in the hub whose people this viewer may see. */
export function shownAddedTeams(roles: Roles): TeamId[] {
	if (!can(roles, 'teams.lead')) return [];
	const added = activeTeamIds().filter((t) => !isBuiltInTeam(t));
	if (can(roles, 'roles.manage')) return added;
	const lead = leadTeamsOf(roles);
	return added.filter((t) => lead.includes(t));
}

/** The teams this viewer may add members to and take them off. AV's come from the Roster. */
export function managedTeams(roles: Roles, youthOn: boolean): TeamId[] {
	if (!can(roles, 'teams.lead')) return [];
	const admin = can(roles, 'roles.manage');
	const lead = leadTeamsOf(roles);
	return activeTeamIds().filter(
		(t) => t !== 'av' && (youthOn || t !== 'youth') && mayManageTeamMember(admin, lead, t, 'member')
	);
}

export async function peopleTeams(
	db: D1Database,
	roles: Roles,
	opts: { salt: string; youthOn: boolean; today?: string }
): Promise<PeopleTeam[]> {
	const shown = [...activeTeamIds().filter(isBuiltInTeam), ...shownAddedTeams(roles)];
	const managed = managedTeams(roles, opts.youthOn);
	const today = opts.today ?? todayIso();
	const pick = managed.length
		? await Promise.all([
				listPeople(db),
				listTraining(db),
				servicesInRange(db, derivedSince(today), '9999-12-31'),
				listTeamMembers(db)
			]).then(([people, training, services, stored]) =>
				leadPeoplePick(
					{ people, training, services, stored, today, youthOn: opts.youthOn },
					managed,
					opts.salt
				)
			)
		: [];
	return shown.map((id) => {
		const jobs = hasJobList(id) && can(roles, 'jobs.manage', id);
		return {
			id,
			each: jobs ? eachService(id) : null,
			jobsHref: jobs && can(roles, 'services.read') ? '/admin/setup?show=jobs' : '',
			add: managed.includes(id)
				? pick.filter((p) => !p.onTeams.includes(id)).map(({ value, label }) => ({ value, label }))
				: null,
			addHref:
				id === 'av' && can(roles, 'roster.edit') ? '/my/team/people?team=av&view=roster&add=1' : ''
		};
	});
}
