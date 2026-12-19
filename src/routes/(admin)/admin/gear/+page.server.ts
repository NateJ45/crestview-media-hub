// /admin/gear moved onto the page the team reads: /my/gear, where a person with gear.manage gets
// add, edit, archive, the Archived view and stickers in place (docs/REFERENCE.md "Gear, faults and
// panic cards"). The load answers 308 with the query kept (`gearForward`) after the same check as
// before; the actions stay here, from the shared module, because a tab left open on the old build
// still posts to this address. The stickers, maps and plans pages under this address stay.
import { redirect } from '@sveltejs/kit';
import { gearForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { gearManageActions } from '#lib/server/gear-route.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'gear.manage', url);
	redirect(308, gearForward(url));
};

export const actions = gearManageActions;
