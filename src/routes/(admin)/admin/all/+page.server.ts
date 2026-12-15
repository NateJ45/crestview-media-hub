// The leaders' index (docs/REFERENCE.md "Leaders' index"): every leader place this person may open,
// grouped by destination, each with its one-line lede from admin-nav.ts. Built from the same list
// and the same `can` the sidebar, the phone bar and the search index read, so it can never offer a
// page the person cannot open; a page behind a switch that is off (chat) and a shelved page are
// left out. It follows the workspace the person stands in (`flagsWithDesk`), like every tab strip,
// so an admin never sees two "Overview" rows (docs/LEADER-PAGES-PLAN.md).
import { requireCan } from '#lib/server/guards.js';
import { coordinatorWeek } from '#lib/server/coordinator-week.js';
import { personKey } from '#lib/server/person-key.js';
import { env } from 'cloudflare:workers';
import { adminIndex, flagsWithDesk } from '#lib/admin-nav.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, parent }) => {
	requireCan(locals, 'admin.enter', url);
	const data = await parent();
	return {
		groups: adminIndex(locals.roles, flagsWithDesk(locals.roles, url.pathname, data)),
		// "Your first week as a leader" used to sit on the Needs you page (null once done or put away).
		week: await coordinatorWeek(env.DB, personKey(locals), locals.rota ?? '').catch(() => null)
	};
};
