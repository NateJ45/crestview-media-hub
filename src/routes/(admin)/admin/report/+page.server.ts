import { env } from 'cloudflare:workers';
import { addDays, todayIso } from '#lib/server/db.js';
import { reportData } from '#lib/server/report-data.js';
import { requireCan } from '#lib/server/guards.js';
import { topMisses } from '#lib/server/search-misses.js';
import type { PageServerLoad } from './$types';

// The admin layout guards this page (coordinators only) before this load runs.
export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'report.read', url);
	depends('rota:data');
	const today = todayIso();
	// Searches that found nothing in the last 90 days: words and counts only (search-misses.ts).
	const [report, misses] = await Promise.all([
		reportData(env.DB, today),
		topMisses(env.DB, addDays(today, -89))
	]);
	return { ...report, misses };
};
