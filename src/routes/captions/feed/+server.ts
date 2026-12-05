// The caption feed: new lines after `after`. Signed in with live.follow, or a watch or OBS link
// token (?t=). A plain 404 for anyone else, and while captions are off. Never writes.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { captionFeed } from '#lib/server/captions.js';
import { mayWatch } from '#lib/server/captions-access.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	const token = url.searchParams.get('t');
	if (!(await mayWatch(env.DB, env.LINK_SECRET, locals, token, ['watch', 'obs']))) {
		return new Response('Not found', { status: 404 });
	}
	const after = Number(url.searchParams.get('after') ?? '0');
	const feed = await captionFeed(env.DB, env, Number.isFinite(after) ? after : 0);
	return json(feed, { headers: { 'cache-control': 'private, no-store' } });
};
