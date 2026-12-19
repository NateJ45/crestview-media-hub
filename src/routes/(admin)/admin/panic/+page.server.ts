// /admin/panic moved onto the help page: the leaders' list of cards is `/my/help?view=manage`
// (step 11, part 3). Same capability check as before, then a 308 with the query kept
// (`helpCardsForward`). The old actions stay, for a tab left open on the old build. The card editor
// stays under this address.
import { redirect } from '@sveltejs/kit';
import { helpCardsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { panicListActions } from '#lib/server/panic-list-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'panic.edit', url);
	redirect(308, helpCardsForward(url));
};

export const actions: Actions = panicListActions;
