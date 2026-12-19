// /admin/creative/health moved onto Reports: Creative rota health is
// `/admin/report?show=health&team=creative` (step 11, part 5). Same guard as before (a lead of
// Creative, an admin or a pastor reading), then a 308 with the query kept.
import { redirect } from '@sveltejs/kit';
import { creativeHealthForward } from '#lib/leader-forwards.js';
import { requireLead } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireLead(locals, 'creative', url, 'health.read');
	redirect(308, creativeHealthForward(url));
};
