// Rota setup. The services (name, usual place, livestream), the places and "Add a special
// service" are every team's leaders' (services.edit); the times and the swap date are setup.edit
// (AV leaders). Coordinators and extra recipients are shown, never edited. The hub's own
// switches (search, phone notices, the switch-on cards, the booth code) are on /admin/switches.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { setupData } from '#lib/server/admin-data.js';
import { todayIso } from '#lib/server/db.js';
import { repeatViews } from '#lib/server/repeats.js';
import { requireCan } from '#lib/server/guards.js';
import { setupActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'services.read', url);
	depends('rota:data');
	return {
		...(await setupData(env.DB)),
		repeats: await repeatViews(env.DB, todayIso()),
		canEdit: can(locals.roles, 'setup.edit'),
		canShare: can(locals.roles, 'services.edit'),
		/** Which teams' job numbers this person changes on a service type. */
		mine: { av: can(locals.roles, 'jobs.av'), creative: can(locals.roles, 'jobs.creative') },
		/** "Add a special service" asked for by address (the band schedule's link). */
		add: url.searchParams.get('add') === 'special'
	};
};

export const actions = setupActions((rota) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
}));
