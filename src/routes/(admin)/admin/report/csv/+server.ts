// The report's numbers, one row per day, as a CSV. Counts and dates only (never a name).
// Endpoints sit under the (admin) layout but its load does not guard them, so check here.
import { env } from 'cloudflare:workers';
import { toCsv } from '#lib/report.js';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import { reportData } from '#lib/server/report-data.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireRole(locals, 'coordinator', url);
	const today = todayIso();
	const { rows } = await reportData(env.DB, today);
	return new Response(toCsv(rows), {
		headers: {
			'content-type': 'text/csv; charset=utf-8',
			'content-disposition': `attachment; filename="media-team-report-${today}.csv"`,
			'cache-control': 'private, no-store'
		}
	});
};
