// A finished search that found something, sent as JSON { q, opened? }. Words and counts only
// (src/lib/server/search/loop.ts): who searched is never stored.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { recordSearch } from '#lib/server/search/loop.js';
import { reportAllowed, reporterOf } from '#lib/server/search/report-limits.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'guides.read', url);
	// A cap per person per day (report-limits.ts); over it, nothing is counted.
	const who = reporterOf(locals);
	if (!(await reportAllowed(env.DB, 'log', who))) return json({ ok: false }, { status: 429 });
	let body: { q?: unknown; opened?: unknown } | null;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	const ok = await recordSearch(env.DB, { q: body?.q, opened: body?.opened }, todayIso());
	return json({ ok });
};
