// /admin/gear/map moved onto the team's Booth map page: its leaders' list is `?view=manage`
// (step 11, part 3). Same capability check as before, then a 308 with the query kept
// (`boothMapsForward`). The old actions stay, for a tab left open on the old build.
import { redirect } from '@sveltejs/kit';
import { boothMapsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { oldMapActions } from '#lib/server/gear-maps-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	redirect(308, boothMapsForward(url));
};

export const actions: Actions = oldMapActions;
