// Content Security Policy reports (docs/REFERENCE.md "Security headers"): one compact log line per
// report, directive and blocked origin only, rationed per sender and per minute. No D1, no
// sign-in, always 204.
import type { RequestHandler } from './$types';
import { logAllowance, parseCspReports, readReportBody } from '#lib/server/csp-report.js';

export const POST: RequestHandler = async ({ request }) => {
	const body = await readReportBody(request);
	const lines = parseCspReports(body);
	const sender = request.headers.get('cf-connecting-ip') ?? 'unknown';
	const allowed = lines.length ? logAllowance(sender, lines.length) : 0;
	for (const line of lines.slice(0, allowed)) console.log(JSON.stringify(line));
	return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
