// Every result for a search, with filters (/search?q=). The same engine and guards as the
// palette's /search.json/q; nothing here is cached.
import { dev } from '$app/env';
import { env } from 'cloudflare:workers';
import { hasChatFilters, parseFilters } from '#lib/chat-hub.js';
import { requireCan } from '#lib/server/guards.js';
import { facets } from '#lib/server/search/query.js';
import { runSearch } from '#lib/server/search/run.js';
import { liveProviders, viewerOf } from '#lib/server/search/request.js';
import { scopeFor } from '#lib/server/search/viewer.js';
import { voiceOn } from '#lib/server/search/voice.js';
import type { PageServerLoad } from './$types';

// The team layout already marks these pages private and never cached.
export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	const p = url.searchParams;
	const q = (p.get('q') ?? '').trim().slice(0, 200);
	const filters = {
		kind: p.get('kind') ?? '',
		room: p.get('room') ?? '',
		job: p.get('job') ?? '',
		status: p.get('status') ?? ''
	};
	const providers = await liveProviders();
	const viewer = viewerOf(locals);
	const result = q
		? await runSearch(env.DB, viewer, q, {
				filters,
				perGroup: filters.kind ? 50 : 8,
				card: !Object.values(filters).some(Boolean),
				explain: dev && p.has('explain'),
				embedder: providers.embed
			})
		: null;
	return {
		q,
		filters,
		result,
		facets:
			q && !hasChatFilters(parseFilters(q).f)
				? await facets(env.DB, await scopeFor(env.DB, viewer), q)
				: null,
		/** Whether "Ask the hub" can be used here, and whether to say how to turn it on. */
		ask: { on: !!providers.answer, canTurnOn: locals.roles.includes('admin') },
		voice: await voiceOn(env.DB).catch(() => false)
	};
};
