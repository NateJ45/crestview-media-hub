// Speed timings from the reporter (#lib/vitals.ts), sent with sendBeacon as JSON when a page is
// hidden. Signed-in only, and nothing is written before that is checked (public endpoints never
// write to D1 before the caller is verified). Counts only: who sent it is never stored, and each
// person has a daily allowance (self_limits). Always a bare status; signed out gets nothing but 401.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { parseSpeedBatch, recordSpeed } from '#lib/server/speed.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const done = (status: number) =>
	new Response(null, { status, headers: { 'cache-control': 'no-store' } });

export const POST: RequestHandler = async ({ locals, request }) => {
	if (!locals.user) return done(401);
	if (!request.headers.get('content-type')?.startsWith('application/json')) return done(415);
	const text = await request.text().catch(() => '');
	if (text.length > 8_000) return done(413);
	let body: unknown = null;
	try {
		body = JSON.parse(text);
	} catch {
		return done(400);
	}
	const batch = parseSpeedBatch(body);
	if (!batch) return done(400);
	const who = personKey(locals) || `user:${locals.user.id}`;
	const ok = await recordSpeed(env.DB, batch, todayIso(), who);
	return done(ok ? 204 : 429);
};
