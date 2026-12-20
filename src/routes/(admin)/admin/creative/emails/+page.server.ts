// /admin/creative/emails is the Creative emails view of the emails page
// (`/admin/emails?view=creative`, step 11, part 4). Same guard as before (a lead of Creative or an
// admin, a plain 404 for anyone else), then a 308 with the query kept (`person` is `creativePerson`
// there). The page was read only and had no actions.
import { redirect } from '@sveltejs/kit';
import { emailsViewForward } from '#lib/leader-forwards.js';
import { requireLead } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireLead(locals, 'creative', url, 'shoots.manage');
	redirect(308, emailsViewForward(url, 'creative'));
};
