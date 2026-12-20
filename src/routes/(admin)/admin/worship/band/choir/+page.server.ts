// /admin/worship/band/choir moved onto the page the team reads: /my/team/people, Choir view
// (docs/REFERENCE.md "Choir"). The load answers 308 with the query kept (`choirForward`), after the
// same check as before (`choir.manage`); the actions stay here, from the shared module, because a
// tab left open on the old build still posts to this address.
import { redirect } from '@sveltejs/kit';
import { choirForward } from '#lib/leader-forwards.js';
import { choirActions } from '#lib/server/choir-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'choir.manage', url);
	redirect(308, choirForward(url));
};

export const actions = choirActions;
