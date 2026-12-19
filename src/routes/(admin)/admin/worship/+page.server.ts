// /admin/worship moved onto the page it is about (step 11): a file is on its service's page, under
// Files, and the switches are on Switches. This address keeps its guard and forwards:
//  - someone who manages the files (`worship.manage`): the service page's Files, for the date or
//    file the link names, else the next service day;
//  - someone who only reads them and may open Church overview (church staff, the pastor): its
//    "Worship files" list (`/admin/staff#files`), the same five weeks they saw here;
//  - anyone else who could read it (an editor holds `worship.read` and neither of those): the
//    same list, here, read only.
// The actions stay exported under their old names, so a tab left open on the old build still
// posts here; each checks its own capability.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { docNamedBy, worshipForward, WORSHIP_READ_FORWARD } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { worshipFileActions } from '#lib/server/worship-file-actions.js';
import { getWorshipDoc } from '#lib/server/worship-docs.js';
import { loadWorshipList } from '#lib/server/worship-list.js';
import { oldWorshipSwitchActions } from '#lib/server/worship-switch-actions.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.read', url);
	if (can(locals.roles, 'worship.manage')) {
		const id = docNamedBy(url);
		const doc = id ? await getWorshipDoc(env.DB, id.slice(0, 64)) : null;
		redirect(308, worshipForward(url, doc?.sunday ?? null));
	}
	if (can(locals.roles, 'staff.overview')) redirect(308, WORSHIP_READ_FORWARD);
	return { files: (await loadWorshipList(env.DB, false)).files };
};

export const actions: Actions = { ...worshipFileActions, ...oldWorshipSwitchActions };
