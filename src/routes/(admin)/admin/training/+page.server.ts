// Training moved onto Team training (`/my/learn/team`, step 11 part 3). This address keeps its
// check, forwards with the query (`trainingForward`), and still answers the actions a tab left open
// on the old build posts here (the level in the table and a board move).
import { redirect } from '@sveltejs/kit';
import { trainingForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { trainingActions } from '#lib/server/training-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'rota.read', url);
	redirect(308, trainingForward(url));
};

export const actions: Actions = trainingActions;
