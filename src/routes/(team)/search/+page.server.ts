// Every result for a search, with filters (/search?q=). The same engine and guards as the
// palette's /search.json/q; nothing here is cached.
import { dev } from '$app/env';
import { env } from 'cloudflare:workers';
import { hasChatFilters, parseFilters } from '#lib/chat-hub.js';
import { requireCan } from '#lib/server/guards.js';
import { facets } from '#lib/server/search/query.js';
import { refreshIndex } from '#lib/server/search/refresh.js';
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
	const viewer = viewerOf(locals);
	// The index check and what this person may see start beside the settings, and the results and the
	// filter counts then read together.
	const ready = q ? refreshIndex(env.DB, { today: viewer.today }) : Promise.resolve();
	const scope = q ? scopeFor(env.DB, viewer) : null;
	const voiceP = voiceOn(env.DB).catch(() => false);
	ready.catch(() => {});
	scope?.catch(() => {});
	const providers = await liveProviders();
	const [result, counted, voice] = await Promise.all([
		q && scope
			? runSearch(env.DB, viewer, q, {
					filters,
					perGroup: filters.kind ? 50 : 8,
					card: !Object.values(filters).some(Boolean),
					explain: dev && p.has('explain'),
					embedder: providers.embed,
					ready,
					scope
				})
			: null,
		q && scope && !hasChatFilters(parseFilters(q).f)
			? ready.then(async () => facets(env.DB, await scope, q))
			: null,
		voiceP
	]);
	return {
		q,
		filters,
		result,
		facets: counted,
		/** Whether "Ask the hub" can be used here, and whether to say how to turn it on. */
		ask: { on: !!providers.answer, canTurnOn: locals.roles.includes('admin') },
		voice
	};
};
