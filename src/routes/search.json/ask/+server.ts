// "Ask the hub": POST JSON { q }. Off unless an admin turned it on and the key exists
// (docs/SWITCH.md). Answers only from rows this person may see (ai/ask.ts); counts only.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { askHub } from '#lib/server/search/ai/ask.js';
import { refreshIndex } from '#lib/server/search/refresh.js';
import { liveProviders, viewerOf } from '#lib/server/search/request.js';
import { scopeFor } from '#lib/server/search/viewer.js';
import { nearest } from '#lib/server/search/ai/meaning.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'guides.read', url);
	let body: { q?: unknown } | null;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'bad request' }, { status: 400 });
	}
	const q = typeof body?.q === 'string' ? body.q : '';
	const providers = await liveProviders();
	if (!providers.answer) return json({ error: 'off' }, { status: 404 });
	const viewer = viewerOf(locals);
	await refreshIndex(env.DB, { today: viewer.today });
	const scope = await scopeFor(env.DB, viewer);
	const meaning = providers.embed
		? await nearest(env.DB, scope, providers.embed, q).catch(() => undefined)
		: undefined;
	const answer = await askHub(env.DB, scope, q, providers.answer, { meaning });
	return json(answer, { headers: { 'cache-control': 'private, no-store' } });
};
