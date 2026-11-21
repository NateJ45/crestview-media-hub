import { env } from 'cloudflare:workers';
import { draftData } from '#lib/server/admin-data.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return draftData(env.DB);
};
