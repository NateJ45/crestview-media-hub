// Rota setup. The services (name, usual place, livestream), the places and "Add a special
// service" are every team's leaders' (services.edit); the times and the swap date are setup.edit
// (AV leaders). Coordinators and extra recipients are shown, never edited. The hub's own
// switches (search, phone notices, the switch-on cards, the booth code) are on /admin/switches.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { setupData } from '#lib/server/admin-data.js';
import { getKindDefaults } from '#lib/server/band-rota.js';
import { todayIso } from '#lib/server/db.js';
import { readComingRows } from '#lib/server/catalog.js';
import { repeatViews } from '#lib/server/repeats.js';
import { requireCan } from '#lib/server/guards.js';
import { setupActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import { reachesAll } from '#lib/team-reach.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'services.read', url);
	// Everything here is shared by every team. A leader of a team added in the hub has only their own
	// team's jobs in Rota setup (team-reach.ts), so nothing of the other teams' is read for them.
	if (!reachesAll(locals.roles, 'services.read')) redirect(303, '/admin/setup/jobs');
	// Adding a service is on Services since 2026-12-19; an older link still gets there.
	if (url.searchParams.get('add') === 'special') redirect(307, '/my/schedule?add=1');
	depends('rota:data');
	const today = todayIso();
	const [data, repeats, bandWords, coming] = await Promise.all([
		setupData(env.DB),
		repeatViews(env.DB, today),
		getKindDefaults(env.DB),
		// Who is on which seat, so a service's sheet can say what a change would do.
		can(locals.roles, 'services.edit') ? readComingRows(env.DB, today) : []
	]);
	return {
		...data,
		repeats,
		/** The band's usual call time and rehearsal words, by service type. */
		bandWords,
		coming,
		canEdit: can(locals.roles, 'setup.edit'),
		canShare: can(locals.roles, 'services.edit'),
		/** Which teams' job numbers this person changes on a service type. */
		mine: {
			av: can(locals.roles, 'jobs.manage', 'av'),
			creative: can(locals.roles, 'jobs.manage', 'creative'),
			worship: can(locals.roles, 'jobs.manage', 'worship')
		},
		/** Read by tabs opened before adding moved to Services; take it out after December 2026. */
		add: false
	};
};

export const actions = setupActions((rota) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
}));
