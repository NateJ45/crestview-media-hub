// Rota setup: the Sheet's Setup tab, read only. The hub's own switches (search, phone notices,
// the switch-on cards, the booth code) moved to /admin/switches on 2026-12-02.
import { env } from 'cloudflare:workers';
import { setupData } from '#lib/server/admin-data.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return await setupData(env.DB);
};
