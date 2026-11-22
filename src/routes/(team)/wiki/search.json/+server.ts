// Every guide cut into searchable pieces, fetched once by the search palette and kept in
// memory. Team only; a minute of private caching keeps typing snappy without going stale.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { searchEntriesFor } from '#lib/server/wiki.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	const entries = await searchEntriesFor(env.DB);
	return json(entries, { headers: { 'cache-control': 'private, max-age=60' } });
};
