// Your team is a part of Roles and teams (/admin/people/roles?view=team). This address keeps its query and
// forwards there; it checks what it always checked (`teams.lead`; an admin, who used to be sent to Roles,
// lands on Roles there too, since "Your team" is not theirs). It still exports its own actions (a tab left
// open on the old build posts to them, `emailHold` included); each checks `teams.lead` again.
import { redirect } from '@sveltejs/kit';
import { yourTeamForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { oldTeamActions } from '#lib/server/your-team-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'teams.lead', url);
	redirect(308, yourTeamForward(url));
};

export const actions: Actions = oldTeamActions;
