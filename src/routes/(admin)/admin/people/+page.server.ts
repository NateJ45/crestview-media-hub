// /admin/people (the Roster) moved onto the page the team reads: /my/team/people, the AV team's
// Roster view (docs/REFERENCE.md "Profiles and team directory"). The load answers 308 with the query
// kept (`?add=1`, `?from=<enquiry>`; `rosterForward`), after the same capability check as before; the
// actions stay here, from the shared module, because a tab left open on the old build still posts to
// this address. The person's own page (/admin/people/<name>) stays where it is.
import { redirect } from '@sveltejs/kit';
import { rosterForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { rosterOldActions } from '#lib/server/roster-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'rota.read', url);
	redirect(308, rosterForward(url));
};

export const actions = rosterOldActions;
