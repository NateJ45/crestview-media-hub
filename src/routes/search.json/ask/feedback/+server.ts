// "Did this help?" from the answer card, as JSON { q, vote, first, guide }: up, down, none (no
// answer) or tell (the asker pressed "Tell the coordinators"). Any `first` sent is ignored: the
// people count is the server's own, and each person has a daily cap (search/report-limits.ts). Words and counts only
// (src/lib/server/search/ask-feedback.ts): who asked is never stored, names are dropped.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { recordAskFeedback } from '#lib/server/search/ask-feedback.js';
import { reportAllowed, reporterOf } from '#lib/server/search/report-limits.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'guides.read', url);
	// A cap per person per day (report-limits.ts); over it, nothing is counted.
	const who = reporterOf(locals);
	if (!(await reportAllowed(env.DB, 'feedback', who))) return json({ ok: false }, { status: 429 });
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ ok: false }, { status: 400 });
	}
	const b = (body ?? {}) as { q?: unknown; vote?: unknown; guide?: unknown };
	const ok = await recordAskFeedback(
		env.DB,
		{ q: b.q, vote: b.vote, guide: b.guide },
		todayIso(),
		who
	);
	return json({ ok });
};
