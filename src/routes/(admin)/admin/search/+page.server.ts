// /admin/search moved onto Hub upkeep: `/admin/feedback?show=search` (step 11, part 5). Same capability check
// as before, then a 308 with the query kept (`upkeepForward`). The old actions stay, for a tab left open on the old build.
import { redirect } from '@sveltejs/kit';
import { upkeepForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { searchActions } from '#lib/server/upkeep-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'search.manage', url);
	redirect(308, upkeepForward(url, 'search'));
};

export const actions: Actions = searchActions;
