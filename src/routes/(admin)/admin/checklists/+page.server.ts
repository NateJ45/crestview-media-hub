import { env } from 'cloudflare:workers';
import { checklistsData } from '#lib/server/admin-data.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return checklistsData(env.DB);
};
