// /admin/events moved onto the page the team reads: /my/events, Manage view (docs/REFERENCE.md
// "Events rota"). The load answers 308 with the query kept (`eventsForward`), after the same
// capability check as before; the actions stay here, from the shared module, because a tab left
// open on the old build still posts to this address.
import { redirect } from '@sveltejs/kit';
import { eventsForward } from '#lib/leader-forwards.js';
import { eventsActions } from '#lib/server/events-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'events.manage', url);
	redirect(308, eventsForward(url));
};

export const actions = eventsActions;
