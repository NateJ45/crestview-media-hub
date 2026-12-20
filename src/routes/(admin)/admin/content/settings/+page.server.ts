// /admin/content/settings is the Links and checks part of Switches (`/admin/switches?show=links`,
// step 11 part 5). Same capability check as before ('settings.edit'; the Website and words layout
// above it still asks 'content.list', which every holder of 'settings.edit' also has), then a 308
// with the query kept (`switchesPartForward`). The old actions stay, for a tab left open on the
// old build.
import { redirect } from '@sveltejs/kit';
import { switchesPartForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { linksActions } from '#lib/server/links-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'settings.edit', url);
	redirect(308, switchesPartForward(url, 'links'));
};

export const actions: Actions = linksActions;
