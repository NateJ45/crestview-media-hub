// Roles and teams: one leaders' page with up to three parts (step 11, part 2). Each part is the old page it
// came from and asks that page's own capability, in the data and again in every action:
//   - Roles: who holds what (`roles.manage`; the page as it was, rethought 2026-12-10);
//   - Your team: a team lead's own team (`teams.lead`; it was /admin/people/team; admins have Roles instead);
//   - Teams: add, rename, retire and bring back a team (`teams.manage`; it was /admin/content/teams).
// A part the person may not open is left out of the page data on the server, never hidden on screen. The
// Roles fields keep the shapes the page always returned (`rows`, `holds`...); the other two parts are new
// fields (`yourTeam`, `manageTeams`). The old addresses forward here and keep exporting their own actions.
import { requireAnyCan } from '#lib/server/guards.js';
import { manageTeamsDesk, manageTeamsNamedActions } from '#lib/server/manage-teams-route.js';
import { rolesActions, rolesDesk, rolesParts } from '#lib/server/roles-route.js';
import { yourTeamActions, yourTeamDesk } from '#lib/server/your-team-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	// Open to anyone with one of the three; the first named explains a refusal.
	requireAnyCan(locals, ['teams.lead', 'roles.manage', 'teams.manage'], url);
	depends('rota:data');
	// The parts start together (docs/PERFORMANCE.md "Leaders area"); each only for who may have it.
	const [access, yourTeam, manageTeams] = await Promise.all([
		rolesDesk(locals),
		yourTeamDesk(locals),
		manageTeamsDesk(locals)
	]);
	return {
		parts: rolesParts(locals.roles),
		...(access ?? {}),
		/** The Roles part's fields once more as one object, for the screen (the same data, sent once). */
		rolesDesk: access,
		yourTeam,
		manageTeams
	};
};

export const actions: Actions = {
	// Roles (`roles.manage`), under the names the page has always had.
	...rolesActions,
	// Your team (`teams.lead`) and Teams (`teams.manage`): distinct names, each checking its own capability.
	...yourTeamActions,
	...manageTeamsNamedActions
};
