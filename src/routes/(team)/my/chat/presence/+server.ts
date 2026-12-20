// Presence (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): online, idle or offline, never a time.
//   POST {op: 'beat', active, room?}  a heartbeat from a visible hub tab (every minute). Answers
//        with the presence of the people this person may see: the room's people when `room` is
//        given and `accessForRoom` opens it, and the other people in their direct messages.
//   POST {op: 'invisible', on}  the person's own Invisible choice (shows them as offline).
//   POST {op: 'typing', room, mode}  the typing indicator (chat parity, package 3). mode 'on' says
//        "I am typing here" (the moment is kept on the heartbeat row), 'off' clears it, 'read' only
//        asks. Every mode answers with the first names of the OTHER people typing in that room, for
//        people this person may already see there (`accessForRoom`, never someone they muted).
//        The socket's own typing signal carries no person: it only tells screens to ask here.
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
	setTyping,
	typingKeys,
	viewerOf
} from '#lib/server/chat.js';
import { chatPeople, roomKeys } from '#lib/server/chat-people.js';
import { mutedKeys } from '#lib/server/chat-notify.js';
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
	if (b?.op === 'typing') {
		if (!isRoomId(b.room)) error(400, 'Unknown request');
		const a = await accessForRoom(env.DB, viewer, b.room);
		if (!a.ok) error(404, 'Not found');
		if (b.mode === 'on' || b.mode === 'off') {
			// A refusal (a room they may read but not post in) is the same quiet empty answer.
			await setTyping(env.DB, viewer, b.room, b.mode === 'on');
		}
		const [people, muted, typing] = await Promise.all([
			chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? ''),
			mutedKeys(env.DB, viewer).catch(() => new Set<string>()),
			typingKeys(env.DB, viewer, a.roomId)
		]);
		const seen = new Set(roomKeys(people, a, viewer.key));
		const names = typing
			.filter((k) => seen.has(k) && !muted.has(k))
			.flatMap((k) => (people.get(k)?.first ? [people.get(k)!.first] : []));
		return json({ typing: names }, { headers: noStore });
	}
	if (b?.op !== 'beat') error(400, 'Unknown request');
	// Together, as every open tab asks this each minute; the states are read once the beat is stored.
	const [beat, people, access, partners] = await Promise.all([
		heartbeat(env.DB, viewer, b.active === true),
		chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? ''),
		isRoomId(b.room) ? accessForRoom(env.DB, viewer, b.room) : null,
		dmPartners(env.DB, viewer)
	]);
	if (!beat) error(404, 'Not found');
	// Only people this person could already see in chat: the open room's people and DM partners.
	const keys = new Set<string>(partners);
	if (access?.ok) for (const k of roomKeys(people, access, viewer.key)) keys.add(k);
	const states = await presenceFor(env.DB, [...keys]);
	const presence: Record<string, string> = {};
	for (const [k, s] of states) {
		const pid = people.get(k)?.pid;
		if (pid) presence[pid] = s;
	}
	return json({ presence }, { headers: noStore });
};
