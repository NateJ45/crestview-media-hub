// Presence (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): online, idle or offline, never a time.
//   POST {op: 'beat', active, room?}  a heartbeat from a visible hub tab (every minute). Answers
//        with the presence of the people this person may see: the room's people when `room` is
//        given and `accessForRoom` opens it, and the other people in their direct messages.
//   POST {op: 'invisible', on}  the person's own Invisible choice (shows them as offline).
// The person is always `locals`. The answer is keyed by opaque ids, never names.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { requireCan } from '#lib/server/guards.js';
import {
	accessForRoom,
	dmPartners,
	heartbeat,
	presenceFor,
	setInvisible,
	viewerOf
} from '#lib/server/chat.js';
import { chatPeople, roomKeys } from '#lib/server/chat-people.js';
import type { RequestHandler } from './$types';

export const prerender = false;
const noStore = { 'cache-control': 'private, no-store' };

export const POST: RequestHandler = async ({ locals, request, url }) => {
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
		error(415, 'JSON only');
	requireCan(locals, 'chat.read', url);
	const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const viewer = viewerOf(locals);
	if (b?.op === 'invisible') {
		if (!(await setInvisible(env.DB, viewer, b.on === true))) error(404, 'Not found');
		return json({ ok: true, invisible: b.on === true }, { headers: noStore });
	}
	if (b?.op !== 'beat') error(400, 'Unknown request');
	if (!(await heartbeat(env.DB, viewer, b.active === true))) error(404, 'Not found');
	const people = await chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '');
	// Only people this person could already see in chat: the open room's people and DM partners.
	const keys = new Set<string>();
	if (isRoomId(b.room)) {
		const a = await accessForRoom(env.DB, viewer, b.room);
		if (a.ok) for (const k of roomKeys(people, a, viewer.key)) keys.add(k);
	}
	for (const k of await dmPartners(env.DB, viewer)) keys.add(k);
	const states = await presenceFor(env.DB, [...keys]);
	const presence: Record<string, string> = {};
	for (const [k, s] of states) {
		const pid = people.get(k)?.pid;
		if (pid) presence[pid] = s;
	}
	return json({ presence }, { headers: noStore });
};
