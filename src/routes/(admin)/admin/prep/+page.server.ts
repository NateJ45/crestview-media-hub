// /admin/prep moved onto the page it is about (step 11): what we need for a Sunday is under Files on
// that date's service page. This address keeps its guard and forwards to the Files of the date the
// link names, else of the next service day (what is due soon still shows in Needs you). The needs'
// actions stay exported under their old names, so a tab left open on the old build still posts
// here; each checks `prep.manage`.
import { redirect } from '@sveltejs/kit';
import { prepForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { prepNeedActions } from '#lib/server/prep-need-actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'prep.manage', url);
	redirect(308, prepForward(url));
};

export const actions: Actions = prepNeedActions;
