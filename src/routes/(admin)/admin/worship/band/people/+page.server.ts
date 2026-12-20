// /admin/worship/band/people moved onto the page the team reads: /my/team/people, Band view
// (docs/REFERENCE.md "Worship band rota"). The load answers 308 with the query kept
// (`bandPeopleForward`), after the same check as before (`band.people`, dark behind `bandRota`);
// the actions stay here, from the shared module, because a tab left open on the old build still
// posts to this address.
import { redirect } from '@sveltejs/kit';
import { bandPeopleForward } from '#lib/leader-forwards.js';
import { bandPeopleActions } from '#lib/server/band-people-route.js';
import { requireBand } from '#lib/server/band-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	await requireBand(locals, url, 'band.people');
	redirect(308, bandPeopleForward(url));
};

export const actions = bandPeopleActions;
