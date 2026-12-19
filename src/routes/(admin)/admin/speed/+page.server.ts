// /admin/speed moved onto Hub upkeep: `/admin/feedback?show=speed` (step 11, part 5). Same capability check
// as before, then a 308 with the query kept (`upkeepForward`).
import { redirect } from '@sveltejs/kit';
import { upkeepForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'feedback.triage', url);
	redirect(308, upkeepForward(url, 'speed'));
};
