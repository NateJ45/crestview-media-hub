// The people column for one room (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): GET ?room=<id>.
// Re-derives access through `accessForRoom`; the same plain 404 for anything it refuses. People
// come from the team directory (chat-people.ts): opaque ids, first name and last initial, chips,
// and (with team.directory) faces and the card's words. Presence comes with it, never a time.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { accessForRoom, chatAvailable, presenceFor, viewerOf } from '#lib/server/chat.js';
import { chatPeople, roomKeys, roomPeople } from '#lib/server/chat-people.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'chat.read', url);
	const room = url.searchParams.get('room');
	if (!isRoomId(room)) error(404, 'Not found');
	const viewer = viewerOf(locals);
	const a = await accessForRoom(env.DB, viewer, room);
	if (!a.ok) error(404, 'Not found');
	const people = await chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '');
	const groups = roomPeople(people, a, viewer.key);
	const states = await presenceFor(env.DB, roomKeys(people, a, viewer.key));
	const presence: Record<string, string> = {};
	for (const [k, s] of states) {
		const pid = people.get(k)?.pid;
		if (pid) presence[pid] = s;
	}
	return json({ groups, presence }, { headers: { 'cache-control': 'private, no-store' } });
};
