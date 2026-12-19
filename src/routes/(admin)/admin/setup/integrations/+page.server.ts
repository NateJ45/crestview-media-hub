// /admin/setup/integrations is the Booth links part of Switches (`/admin/switches?show=booth`,
// step 11 part 5). Admins only (integrations.manage), checked as before, then a 308 with the query
// kept (`switchesPartForward`). The old actions stay, for a tab left open on the old build.
import { redirect } from '@sveltejs/kit';
import { switchesPartForward } from '#lib/leader-forwards.js';
import { boothActions } from '#lib/server/booth-links-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'integrations.manage', url);
	redirect(308, switchesPartForward(url, 'booth'));
};

export const actions: Actions = boothActions;
