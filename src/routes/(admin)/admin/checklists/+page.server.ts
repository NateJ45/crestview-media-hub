import { env } from 'cloudflare:workers';
import { checklistsData } from '#lib/server/admin-data.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return checklistsData(env.DB);
};
