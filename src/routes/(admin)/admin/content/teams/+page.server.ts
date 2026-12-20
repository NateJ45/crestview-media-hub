// Teams is a part of Roles and teams (/admin/people/roles?view=teams). This address keeps its query and
// forwards there; it checks what it always checked (`teams.manage`). It still exports its own actions (a tab
// left open on the old build posts to them); each checks `teams.manage` again.
import { redirect } from '@sveltejs/kit';
import { manageTeamsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { manageTeamsActions } from '#lib/server/manage-teams-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'teams.manage', url);
	redirect(308, manageTeamsForward(url));
};

export const actions: Actions = manageTeamsActions;
