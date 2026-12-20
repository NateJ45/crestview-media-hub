// The document library list is a view of Academy editing now (/admin/wiki?kind=documents). Same capability check as before,
// then a 308 with the query kept (`academyEditingForward`).
// A tab left open on the old build still posts to its actions, so they stay (from the shared module).
import { redirect } from '@sveltejs/kit';
import { academyEditingForward } from '#lib/leader-forwards.js';
import { documentActions } from '#lib/server/academy-editing-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'library.manage', url);
	redirect(308, academyEditingForward(url, 'documents'));
};

export const actions: Actions = documentActions;
