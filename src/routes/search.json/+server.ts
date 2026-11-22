// Everything the hub search (Ctrl+K) can find for the signed-in person, built on request
// from the live tables and filtered by their roles (src/lib/server/search-sources.ts). The
// palette fetches it once per visit and ranks in the browser; the service worker keeps the
// last copy so search still works in the booth with no signal. Private, never shared caches.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { buildSearchIndex } from '#lib/server/search-sources.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'guides.read', url);
	const index = await buildSearchIndex(env.DB, {
		roles: locals.roles,
		rota: locals.onRota ? locals.rota : null,
		today: todayIso()
	});
	return json(index, { headers: { 'cache-control': 'private, max-age=60', vary: 'cookie' } });
};
