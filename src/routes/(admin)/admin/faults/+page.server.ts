// /admin/faults moved onto Gear as its Faults tab: /my/gear/faults (docs/REFERENCE.md "Gear, faults
// and panic cards"). The load answers 308 with the query kept (`?item=`; `faultsForward`) after the
// same check as before; the actions stay here, from the shared module, because a tab left open on
// the old build still posts to this address.
import { redirect } from '@sveltejs/kit';
import { faultsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { faultActions } from '#lib/server/faults-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'faults.manage', url);
	redirect(308, faultsForward(url));
};

export const actions = faultActions;
