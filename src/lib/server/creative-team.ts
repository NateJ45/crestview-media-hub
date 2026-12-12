// The one read of who is on the Creative team (flow audit package 6): the Roster, the Training tab
// and Roles' Creative members, through `creativeTeam` (rota-teams.ts). The Creative rota picker and
// cover list (admin-data.ts), the Creative People page (creative-people.ts), Creative rota health
// and the Roles screen all take their list from here, so they can no longer disagree.
import { creativeTeam, type CreativeRoleRow, type CreativeTeam } from '#lib/rota-teams.js';
import type { Person, Training } from '#lib/rota-types.js';
import { listPeople, listTraining } from './db.js';
import { listTeamMembers } from './team-members.js';

/** Roles' live Creative team rows, as the list needs them. */
export async function creativeRoleRows(db: D1Database): Promise<CreativeRoleRow[]> {
	const rows = await listTeamMembers(db, 'creative').catch(() => []);
	return rows
		.filter((r) => !r.revokedAt)
		.map((r) => ({ subject: r.subject, kind: r.kind, name: r.name }));
}

/** The Creative team, reading what the caller has not already read. */
export async function readCreativeTeam(
	db: D1Database,
	today: string,
	have: { people?: Person[]; training?: Training[] } = {}
): Promise<CreativeTeam> {
	const [people, training, roles] = await Promise.all([
		have.people ?? listPeople(db),
		have.training ?? listTraining(db),
		creativeRoleRows(db)
	]);
	return creativeTeam(people, training, roles, today);
}
