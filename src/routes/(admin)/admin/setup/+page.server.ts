// Rota setup: the Sheet's Setup tab. Service names and times, the swap date and "Add a special
// service" are editable here (setup.edit, contract 1.8). Coordinators and extra recipients are
// shown, never edited: who may sign in and who gets coordinator emails stay in the Sheet. The
// hub's own switches (search, phone notices, the switch-on cards, the booth code) are on
// /admin/switches.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { setupData } from '#lib/server/admin-data.js';
import { requireCan } from '#lib/server/guards.js';
import { setupActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return { ...(await setupData(env.DB)), canEdit: can(locals.roles, 'setup.edit') };
};

export const actions = setupActions((rota) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
}));
