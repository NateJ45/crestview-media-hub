import { env } from 'cloudflare:workers';
import { overviewData } from '#lib/server/admin-data.js';
import { todayIso } from '#lib/server/db.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return overviewData(env.DB, todayIso());
};
