// The leaders' index (docs/REFERENCE.md "Leaders' index"): every leader page this person may open, grouped
// by destination, each with its one-line lede from admin-nav.ts. Built from the same list and
// the same `can` the sidebar, the phone bar and the search index read, so it can never offer a
// page the person cannot open; a page behind a switch that is off (chat, away) is left out.
import { requireCan } from '#lib/server/guards.js';
import { adminIndex } from '#lib/admin-nav.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	requireCan(locals, 'admin.enter', url);
	const { adminFlags } = await parent();
	return { groups: adminIndex(locals.roles, adminFlags) };
};
