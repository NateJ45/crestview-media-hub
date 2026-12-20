// The conversations the Chat side panel lists (docs/DESIGN.md "The right rail"): the rooms and direct
// messages the Chat page's own list has (`listRooms`, each behind its own door), cut down to a name
// and the unread numbers. A conversation's messages come from /my/chat/api, which checks again.
// The same plain 404 as the Chat page while chat is closed to this person.
import { env } from 'cloudflare:workers';
import { error, json } from '@sveltejs/kit';
import { panelRooms } from '#lib/chat-ui.js';
import { listRooms, viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'chat.read', url);
	const list = await listRooms(env.DB, viewerOf(locals));
	if (!list) error(404, 'Not found');
	return json(
		{ rooms: panelRooms(list.rooms, list.dms ?? []) },
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
