// "Ask the hub": POST JSON { q, thread? }. Off unless an admin turned it on and the key exists
// (docs/SWITCH.md). Answers only from rows this person may see (ai/ask.ts); counts only.
// The reply streams one JSON object a line (AskEvent): `start`, then each checked sentence as
// it is finished, then `end` with the whole answer. `thread` is the earlier turns of a
// follow-up, kept only in the asker's browser; each follow-up is retrieved and counted again.
// `web` (the `ai.web` switch, on by default) lets the answer search the web.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { askHubStream, cleanHistory, type AskEvent } from '#lib/server/search/ai/ask.js';
import { refreshIndex } from '#lib/server/search/refresh.js';
import { liveProviders, viewerOf, webSearchOn } from '#lib/server/search/request.js';
import { scopeFor } from '#lib/server/search/viewer.js';
import { nearest } from '#lib/server/search/ai/meaning.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const POST: RequestHandler = async ({ locals, request, url }) => {
	requireCan(locals, 'guides.read', url);
	let body: { q?: unknown; thread?: unknown } | null;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'bad request' }, { status: 400 });
	}
	const q = typeof body?.q === 'string' ? body.q : '';
	const history = cleanHistory(body?.thread);
	if (!history) return json({ error: 'bad request' }, { status: 400 });
	const providers = await liveProviders();
	if (!providers.answer) return json({ error: 'off' }, { status: 404 });
	const viewer = viewerOf(locals);
	await refreshIndex(env.DB, { today: viewer.today });
	const scope = await scopeFor(env.DB, viewer);
	const meaning = providers.embed
		? await nearest(env.DB, scope, providers.embed, q).catch(() => undefined)
		: undefined;
	const answerer = providers.answer;
	const web = await webSearchOn(providers);
	const encoder = new TextEncoder();
	const line = (e: AskEvent) => encoder.encode(`${JSON.stringify(e)}\n`);
	const stream = new ReadableStream<Uint8Array>({
		async start(controller) {
			// A shared computer never keeps an answer for offline reading.
			controller.enqueue(line({ t: 'start', keep: !locals.shared }));
			try {
				for await (const e of askHubStream(env.DB, scope, q, answerer, { meaning, history, web }))
					controller.enqueue(line(e));
			} catch (e) {
				console.error('ask stream failed', (e as Error).message);
			}
			controller.close();
		}
	});
	return new Response(stream, {
		headers: {
			'content-type': 'application/x-ndjson; charset=utf-8',
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
