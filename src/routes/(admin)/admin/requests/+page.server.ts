// Moved to /my/requests (step 11: leader pages move onto the page they are about). The address
// still answers with a 308, and the actions stay exported so a tab left open on the old build can
// still post here: each one checks its capability again (layout guards do not cover actions).
import { redirect } from '@sveltejs/kit';
import { requestsForward } from '#lib/leader-forwards.js';
import { requestActions } from '#lib/server/media-requests-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	redirect(308, requestsForward(url));
};

export const actions: Actions = requestActions;
