// /admin/health moved onto Reports: Rota health is `/admin/report?show=health` (step 11, part 5).
// Same capability check as before, then a 308 with the query kept (`healthForward`). The old
// actions stay, for a tab left open on the old build.
import { redirect } from '@sveltejs/kit';
import { healthForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { healthActions } from '#lib/server/reports-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'health.read', url);
	redirect(308, healthForward(url));
};

export const actions: Actions = healthActions;
