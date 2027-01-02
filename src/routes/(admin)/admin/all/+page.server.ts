// Hub settings (docs/REFERENCE.md "Hub settings"; Nathan, 2026-12-19): the nine pages that look after
// the hub, and a search over every other leader place. Both lists come from the same pages and the same
// `can` as the menu and the search index (admin-nav.ts), so they can never offer a page the person
// cannot open; a part behind a switch that is off (chat) and a shelved page are left out.
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { coordinatorWeek } from '#lib/server/coordinator-week.js';
import { personKey } from '#lib/server/person-key.js';
import { env } from 'cloudflare:workers';
import { settingsFinds, settingsPages, type AdminFlags } from '#lib/admin-nav.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'admin.enter', url);
	// As the leaders' layout says it (its `adminFlags`), never `await parent()`: that runs the whole
	// frame again on every tap.
	const [flags, week] = await Promise.all([
		getHubSettings(env.DB)
			.then((s): AdminFlags => ({ chat: !!s.teamChat }))
			.catch((): AdminFlags => ({ chat: true })),
		coordinatorWeek(env.DB, personKey(locals), locals.rota ?? '', locals.roles).catch(() => null)
	]);
	return {
		pages: settingsPages(locals.roles, flags),
		finds: settingsFinds(locals.roles, flags),
		// "Your first week as a leader" used to sit on the Needs you page (null once done or put away).
		week
	};
};
