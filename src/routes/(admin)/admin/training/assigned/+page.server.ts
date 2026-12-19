// Assigned learning moved onto Team training (`/my/learn/team?view=assigned`, step 11 part 3). This
// address keeps its check, forwards with the query (`give=` opens the Give sheet there), and still
// answers the actions a tab left open on the old build posts here (give and end).
import { redirect } from '@sveltejs/kit';
import { assignedForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { assignedActions } from '#lib/server/training-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'learning.assign', url);
	redirect(308, assignedForward(url));
};

export const actions: Actions = assignedActions;
