// The people column for one room (docs/REFERENCE.md "Team chat", DESIGN.md "Chat"): GET ?room=<id>.
// Re-derives access through `accessForRoom`; the same plain 404 for anything it refuses. People
// come from the team directory (chat-people.ts): opaque ids, first name and last initial, chips,
// and (with team.directory) faces and the card's words. Presence comes with it, never a time.
//   GET ?cards=<pid,pid...>[&full=1]: level, XP and earned badges for up to 12 people chat may draw
//   (build B, Nathan 2026-12-05: shown to everyone in chat). Derived, never ranked or sorted by XP.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { isRoomId } from '#lib/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { accessForRoom, chatAvailable, presenceFor, viewerOf } from '#lib/server/chat.js';
import { MAX_CARDS, gameCards } from '#lib/server/chat-game.js';
import { chatPeople, resolvePid, roomKeys, roomPeople } from '#lib/server/chat-people.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'chat.read', url);
	const cards = url.searchParams.get('cards');
	if (cards !== null) {
		const viewer = viewerOf(locals);
		if (!(await chatAvailable(env.DB, viewer))) error(404, 'Not found');
		const people = await chatPeople(env.DB, viewer, env.BETTER_AUTH_SECRET ?? '');
		// Opaque ids only, each resolved among the people chat may draw; anyone else is just left out.
		const keys = cards
			.split(',')
			.slice(0, MAX_CARDS)
			.flatMap((pid) => {
				const k = resolvePid(people, pid);
				return k ? [[pid, k] as const] : [];
			});
		const got = await gameCards(
			env.DB,
			keys.map(([, k]) => k),
			{ adminEmails: env.ADMIN_EMAILS, full: url.searchParams.get('full') === '1' }
		);
		return json(
			{
				cards: Object.fromEntries(
					keys.flatMap(([pid, k]) => (got.has(k) ? [[pid, got.get(k)]] : []))
				)
			},
			{ headers: { 'cache-control': 'private, no-store' } }
		);
	}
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
