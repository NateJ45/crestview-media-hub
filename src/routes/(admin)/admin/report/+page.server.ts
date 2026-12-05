import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { addDays, todayIso } from '#lib/server/db.js';
import { reach } from '#lib/server/push.js';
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
	const [report, misses, phones] = await Promise.all([
		reportData(env.DB, today),
		topMisses(env.DB, addDays(today, -89)),
		reach(env.DB)
	]);
	// Phones: counts only, never who.
	return { ...report, misses, reach: phones, streamLink: can(locals.roles, 'stream.read') };
};
