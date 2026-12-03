// The hub search as you type: ?q= (with kind, room, job, status filters). Same guard as
// /search.json, and every row is filtered by the person's capabilities in SQL
// (src/lib/server/search/query.ts). Private, never cached.
import { dev } from '$app/env';
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { runSearch } from '#lib/server/search/run.js';
import { liveProviders, viewerOf } from '#lib/server/search/request.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	const p = url.searchParams;
	const providers = await liveProviders();
	const result = await runSearch(env.DB, viewerOf(locals), p.get('q') ?? '', {
		filters: {
			kind: p.get('kind') ?? '',
			room: p.get('room') ?? '',
			job: p.get('job') ?? '',
			status: p.get('status') ?? ''
		},
		// Why each row ranked where it did: local development only.
		explain: dev && p.has('explain'),
		embedder: providers.embed
	});
	return json(
		{ ...result, ask: !!providers.answer },
		{
			headers: {
				'cache-control': 'private, no-store',
				'server-timing': `search;dur=${result.ms}`
			}
		}
	);
};
