// /admin/new-people moved onto Sign-ups: its "First eight weeks" part (docs/REFERENCE.md "Newcomer
// path"). Same capability check as before, then a 308 with the query kept (`newPeopleForward`).
// The page was read only, so there are no actions to keep.
import { redirect } from '@sveltejs/kit';
import { newPeopleForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'newcomers.manage', url);
	redirect(308, newPeopleForward(url));
};
