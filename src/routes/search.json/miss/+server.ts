// A search that found nothing, sent by the palette as JSON { q }. Words and a count only
// (src/lib/server/search-misses.ts): who searched is never stored, names are dropped.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { recordMiss } from '#lib/server/search-misses.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'guides.read', url);
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	const b = body as { q?: unknown; first?: unknown } | null;
	const ok = await recordMiss(env.DB, b?.q, todayIso(), b?.first === true);
	return json({ ok });
};
