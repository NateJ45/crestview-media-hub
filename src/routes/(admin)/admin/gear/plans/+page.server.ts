// /admin/gear/plans moved onto the team's Booth map page: the plans are its leaders' list,
// `?view=manage#plans` (step 11, part 3). Same capability check as before, then a 308 with the query
// kept, so "Start a plan" (`?map=&name=`) still opens the New plan sheet (`boothPlansForward`). The old
// actions stay, for a tab left open on the old build. A plan's own editor stays under this address.
import { redirect } from '@sveltejs/kit';
import { boothPlansForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { oldPlanActions } from '#lib/server/gear-maps-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	redirect(308, boothPlansForward(url));
};

export const actions: Actions = oldPlanActions;
