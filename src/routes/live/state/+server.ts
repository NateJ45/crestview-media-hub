// The live run as this viewer may see it. Everyone with `live.follow` (the team and the
// worship team). The sidecar only says "something changed"; the answer comes from here.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { liveState } from '#lib/server/live-view.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'live.follow', url);
	return json(await liveState(env.DB, { rota: locals.rota, roles: locals.roles }), {
		headers: { 'cache-control': 'private, no-store' }
	});
};
