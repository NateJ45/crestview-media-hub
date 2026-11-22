// Contact details are shown here only: coordinators and admins (rota.read, checked below).
import { env } from 'cloudflare:workers';
import { rosterData } from '#lib/server/admin-data.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return rosterData(env.DB);
};
