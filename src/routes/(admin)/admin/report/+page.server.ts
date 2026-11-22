import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { reportData } from '#lib/server/report-data.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

// The admin layout guards this page (coordinators only) before this load runs.
export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'report.read', url);
	depends('rota:data');
	return reportData(env.DB, todayIso());
};
