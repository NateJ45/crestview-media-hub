// The leaders' shoot board moved onto the team's own page (step 11): /admin/shoots answers 308 to
// /my/shoots with the query kept (`?new=1`, a chat message's prefill). It checks what it always
// did, and still answers the old actions, so a tab left open on the old build can post here.
// The screen and the writes are src/lib/server/shoots-leader-route.ts.
import { redirect } from '@sveltejs/kit';
import { shootsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { leaderShootActions } from '#lib/server/shoots-leader-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'shoots.manage', url);
	redirect(308, shootsForward(url));
};

export const actions = leaderShootActions;
