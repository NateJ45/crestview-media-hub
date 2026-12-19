// /admin/emails/history is the Send history view of the emails page (`/admin/emails?view=history`,
// step 11, part 4). Same capability check as before, then a 308 with the query kept. The page had
// no actions.
import { redirect } from '@sveltejs/kit';
import { emailsViewForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'emails.edit', url);
	redirect(308, emailsViewForward(url, 'history'));
};
