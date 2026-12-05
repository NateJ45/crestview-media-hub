// A search that found nothing, sent by the palette as JSON { q }. Words and a count only
// (src/lib/server/search-misses.ts): who searched is never stored, names are dropped. Capped per
// person per day; the people count is the server's own (search/report-limits.ts).
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { recordMiss } from '#lib/server/search-misses.js';
import { reportAllowed, reporterOf } from '#lib/server/search/report-limits.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'guides.read', url);
	// A cap per person per day (report-limits.ts); over it, nothing is counted.
	const who = reporterOf(locals);
	if (!(await reportAllowed(env.DB, 'miss', who))) return json({ ok: false }, { status: 429 });
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	// Only the words: whether this is the person's first report today is the server's call.
	const b = body as { q?: unknown } | null;
	const ok = await recordMiss(env.DB, b?.q, todayIso(), who);
	return json({ ok });
};
