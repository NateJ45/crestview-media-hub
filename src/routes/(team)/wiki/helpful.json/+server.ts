// "Did this guide help?", sent as JSON { page, answer } when someone taps Yes or No. Counts
// only; who sent it is never stored, and one network counts once per guide per day.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { recordHelpful } from '#lib/server/wiki-helpful.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url, getClientAddress }) => {
	requireCan(locals, 'guides.read', url);
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	let ip = 'unknown';
	try {
		ip = getClientAddress();
	} catch {
		/* no address in this environment: everyone shares one guard */
	}
	const r = await recordHelpful(env.DB, body, ip, todayIso());
	return json({ ok: r !== 'bad', counted: r === 'counted' }, { status: r === 'bad' ? 400 : 200 });
};
