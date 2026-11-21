import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { reportData } from '#lib/server/report-data.js';
import type { PageServerLoad } from './$types';

// The admin layout guards this page (coordinators only) before this load runs.
export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return reportData(env.DB, todayIso());
};
