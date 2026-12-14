// Rota setup > Jobs: each team's job list (the job catalogue). Every team's leaders may read it;
// each team's leaders change their own (jobs.av, jobs.creative). The lists come with the layout.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { jobActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'services.read', url);
	return {
		mine: { av: can(locals.roles, 'jobs.av'), creative: can(locals.roles, 'jobs.creative') },
		/** The band's seats are edited in Band setup. */
		canBand: can(locals.roles, 'worship.desk')
	};
};

export const actions = jobActions((rota) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
}));
