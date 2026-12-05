// GIF search for chat (docs/CHAT-PLAN.md step 6, docs/REFERENCE.md "Team chat"):
//   GET ?q=<words>[&offset=<n>]   up to 24 hits from Giphy, rated G; no words = trending.
// A 404 unless teamChat is on, gifSearch is on AND the GIPHY_API_KEY secret is set. Needs chat.post
// and the same chat gates as a room (an under-18 is out while chatMinors is off). Limited per
// person. The words are never logged or stored; only the fields the picker needs go back.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { GIPHY_MAX_OFFSET, cleanQuery } from '#lib/giphy.js';
import { gifSearchOn } from '#lib/hub-settings.js';
import { chatOpenFor, viewerOf } from '#lib/server/chat.js';
import { allowSearch, giphyHits } from '#lib/server/giphy.js';
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const noStore = { 'cache-control': 'private, no-store' };

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.post', url);
	const key = env.GIPHY_API_KEY;
	const viewer = viewerOf(locals);
	if (!key || !(await chatOpenFor(env.DB, viewer)) || !gifSearchOn(await getHubSettings(env.DB)))
		error(404, 'Not found');
	if (!allowSearch(viewer.key))
		return json(
			{ message: 'Slow down a little, then try again.' },
			{ status: 429, headers: noStore }
		);
	const q = cleanQuery(url.searchParams.get('q'));
	const n = Number(url.searchParams.get('offset') ?? 0);
	const offset = Number.isInteger(n) && n >= 0 && n <= GIPHY_MAX_OFFSET ? n : 0;
	const hits = await giphyHits(key, q, offset);
	if (!hits)
		return json(
			{ message: 'Giphy did not answer. Try again in a moment.' },
			{ status: 502, headers: noStore }
		);
	return json({ hits, next: hits.length ? offset + hits.length : null }, { headers: noStore });
};
