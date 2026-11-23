// How to join and use Churchfront. Words only (src/lib/content/churchfront.ts); no D1.
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { LEARN_TABS } from '#lib/team.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	// A worship guest has no job paths, so that tab is left out for them.
	return {
		tabs: LEARN_TABS.filter((t) => can(locals.roles, 'team.enter') || t.href !== '/my/learn/paths')
	};
};
