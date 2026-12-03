// Content Security Policy reports (README "Security headers"): one compact log line per
// report, directive and blocked origin only. No D1, no sign-in, always 204.
import type { RequestHandler } from './$types';
import { parseCspReports, readReportBody } from '#lib/server/csp-report.js';

export const POST: RequestHandler = async ({ request }) => {
	const body = await readReportBody(request);
	for (const line of parseCspReports(body)) console.log(JSON.stringify(line));
	return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
