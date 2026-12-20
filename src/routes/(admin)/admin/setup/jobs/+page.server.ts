// /admin/setup/jobs is the Jobs part of Rota setup (`/admin/setup?show=jobs`, step 11 part 5). Same
// capability check as before, then a 308 with the query kept (`setupJobsForward`). The old actions
// stay, for a tab left open on the old build.
import { redirect } from '@sveltejs/kit';
import { setupJobsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { setupJobActions } from '#lib/server/setup-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'services.read', url);
	redirect(308, setupJobsForward(url));
};

export const actions: Actions = setupJobActions;
