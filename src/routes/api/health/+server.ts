// Uptime check (docs/PERFORMANCE.md "Uptime"): the Worker answers and D1 can be read. One
// `SELECT 1`, no data, no writes, never cached. .github/workflows/health.yml calls it.
import { env } from 'cloudflare:workers';
import type { RequestHandler } from './$types';

const headers = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };

export const GET: RequestHandler = async () => {
	try {
		await env.DB.prepare('SELECT 1').first();
		return Response.json({ ok: true }, { headers });
	} catch {
		return Response.json({ ok: false }, { status: 503, headers });
	}
};
