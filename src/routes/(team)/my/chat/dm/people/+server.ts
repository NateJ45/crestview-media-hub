// Who "New message" may offer (docs/REFERENCE.md "Team chat"): adults only, always, never the viewer; opaque
// ids, first name and last initial, the chip and (with team.directory) the face. A 404 while
// chatDirect is off and for anyone who may not have direct messages (someone under 18 included).
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { listRooms, viewerOf } from '#lib/server/chat.js';
import { dmCandidates } from '#lib/server/chat-people.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'chat.post', url);
	const viewer = viewerOf(locals);
	const list = await listRooms(env.DB, viewer);
	if (!list?.dms) error(404, 'Not found');
	return json(
		{ people: await dmCandidates(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '') },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
