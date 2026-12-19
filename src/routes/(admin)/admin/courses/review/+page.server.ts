// Questions to check is a view of Academy editing now (/admin/wiki?kind=questions). Same capability check as before,
// then a 308 with the query kept (`academyEditingForward`).
// A tab left open on the old build still posts to its actions, so they stay (from the shared module).
import { redirect } from '@sveltejs/kit';
import { academyEditingForward } from '#lib/leader-forwards.js';
import { reviewActions } from '#lib/server/academy-editing-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'courses.review', url);
	redirect(308, academyEditingForward(url, 'questions'));
};

export const actions: Actions = reviewActions;
