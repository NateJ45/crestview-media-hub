// Speed (Insights, behind "More"): how quick the hub feels on the team's own phones and computers,
// per page pattern, over the last 14 days (docs/REFERENCE.md "Insights"). Day counts only.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { speedReport } from '#lib/server/speed.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'feedback.triage', url);
	return { report: await speedReport(env.DB, todayIso()) };
};
