// "Did this help?" from the answer card, as JSON { q, vote, first, guide }: up, down, none (no
// answer) or tell (the asker pressed "Tell the coordinators"). Words and counts only
// (src/lib/server/search/ask-feedback.ts): who asked is never stored, names are dropped.
import { json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { recordAskFeedback } from '#lib/server/search/ask-feedback.js';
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
	const b = (body ?? {}) as { q?: unknown; vote?: unknown; first?: unknown; guide?: unknown };
	const ok = await recordAskFeedback(env.DB, b, todayIso());
	return json({ ok });
};
