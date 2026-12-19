// /admin/chat moved onto Hub upkeep: `/admin/feedback?show=chat` (step 11, part 5). Same capability check
// as before, then a 308 with the query kept (`upkeepForward`). The old action stays, for a tab left open on the old build. The 404 while team chat is off is on the new page.
import { redirect } from '@sveltejs/kit';
import { upkeepForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { chatActions } from '#lib/server/upkeep-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'chat.oversee', url);
	redirect(308, upkeepForward(url, 'chat'));
};

export const actions: Actions = chatActions;
