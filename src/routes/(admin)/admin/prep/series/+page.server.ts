// Moved to /my/series?view=manage (step 11: leader pages move onto the page they are about). The
// address still answers with a 308 after the same check as before, and the actions stay exported
// so a tab left open on the old build can still post here; each checks 'prep.manage' again.
import { redirect } from '@sveltejs/kit';
import { seriesForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { seriesActions } from '#lib/server/series-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'prep.manage', url);
	redirect(308, seriesForward(url));
};

export const actions: Actions = seriesActions;
