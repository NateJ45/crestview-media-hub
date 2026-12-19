// /admin/creative/people moved onto the page the team reads: /my/team/people, the Creative team's
// Roster view (docs/REFERENCE.md "Creative leaders' desk"). The load answers 308 with the query kept
// (`?add=1`; `creativeRosterForward`), after the same guard as before (a lead of Creative, an admin or
// the pastor to read; a plain 404 for anyone else); the actions stay here, from the shared module,
// because a tab left open on the old build still posts to this address.
import { redirect } from '@sveltejs/kit';
import { creativeRosterForward } from '#lib/leader-forwards.js';
import { requireLead } from '#lib/server/guards.js';
import { creativeOldActions } from '#lib/server/creative-people-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	redirect(308, creativeRosterForward(url));
};

export const actions = creativeOldActions;
