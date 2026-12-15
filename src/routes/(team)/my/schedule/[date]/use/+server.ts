// Counts for the service page's Order tab, sent as JSON { key } (same body as the old order page's
// `/my/schedule/next?tab=order/use`): a view when it opens, one for each service switch, cue switch or
// playlist jump. Counts only; who sent it is never stored.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { recordUse } from '#lib/server/usage.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'service.read', url);
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	const ok = await recordUse(env.DB, body, todayIso(), personKey(locals));
	return json({ ok }, { status: ok ? 200 : 400 });
};
