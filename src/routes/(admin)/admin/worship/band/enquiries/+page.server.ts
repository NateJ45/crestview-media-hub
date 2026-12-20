// /admin/worship/band/enquiries moved onto Sign-ups: its "Band and choir" part (docs/REFERENCE.md
// "Worship band rota"). The load answers 308 with the query kept (`bandEnquiriesForward`), after the
// same capability check as before; the actions stay here, from the shared module, because a tab left
// open on the old build still posts to this address.
import { redirect } from '@sveltejs/kit';
import { bandEnquiriesForward } from '#lib/leader-forwards.js';
import { bandEnquiriesActions } from '#lib/server/enquiries-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'band.enquiries', url);
	redirect(308, bandEnquiriesForward(url));
};

export const actions = bandEnquiriesActions;
