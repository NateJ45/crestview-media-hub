// Team chat on the server: the ONLY module that reads or writes the chat tables (migration 0143).
// A spec checks that. Plan: docs/CHAT-PLAN.md; README "Team chat".
//
// Rules it keeps (CLAUDE.md "Team chat"):
//  - The person is always the viewer built from `locals` (`personKey`), never a form field.
//  - Whether a room opens at all is `roomAccess`: off switch, a minor while chatMinors is off, the
//    capability, and then the room's OWN check (a thread asks the thing it is about). Every load
//    and action calls it again; nothing trusts the page.
//  - Nothing is deleted. A writer takes their own message down, a leader hides one; both stay for
//    leaders. Audit rows carry ids only.
//  - Reads only move forward; the socket carries a room id and a counter, never words.
//
// Adding a room kind (team, sunday, custom, ...): add it to `ROOM_KINDS` in chat.ts, write a
// resolver beside `threadAccess` that returns a `RoomAccess` from the room row, and add one case
// to `accessForRoom`. Posting, taking down, hiding, reading and the ticket then work unchanged.
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	PAGE_SIZE,
	RATE_PER_MINUTE,
	RATE_WINDOW_MS,
	cleanBody,
	firstNameOf,
	isSubjectId,
	isThreadKind,
	mayReadEventThread,
	mayReadShootThread,
	threadRoomId,
	viewMessage,
	type BodyProblem,
	type ChatMessage,
	type MessageRow,
	type RoomKind,
	type ThreadKind
} from '#lib/chat.js';
import { audit } from './db.js';
import { getHubSettings } from './hub-settings.js';
import { isMinorNow } from './minors.js';
import { signChatTicket } from '../../../workers/realtime/src/chat.js';

/** Who is asking, cut down from `locals` by the route (`viewerOf`). */
export interface ChatViewer {
	/** personKey(locals). Posts and reads are theirs under this key only. */
	key: string;
	/** The rota name, null for someone signed in only by a grant. Minors are matched by it. */
	rota: string | null;
	roles: readonly AnyRole[];
}

export const viewerOf = (locals: {
	role: string | null;
	rota: string | null;
	user: { id: string } | null;
	roles: readonly AnyRole[];
}): ChatViewer => ({
	key: locals.role === 'guest' ? `guest:${locals.user?.id ?? ''}` : (locals.rota ?? ''),
	rota: locals.rota,
	roles: locals.roles
});

export type Refusal = 'off' | 'minor' | 'forbidden' | 'missing';

/** What the viewer may do in a room. Routes answer every refusal with the same plain 404. */
export type RoomAccess =
	| {
			ok: true;
			roomId: string;
			kind: RoomKind;
			subject: { kind: ThreadKind; id: string } | null;
			/** False when the thing is archived: the words stay, nobody adds more. */
			mayPost: boolean;
			/** chat.oversee: sees the words of taken-down and hidden messages. */
			oversee: boolean;
			moderate: boolean;
			react: boolean;
	  }
	| { ok: false; reason: Refusal };

const no = (reason: Refusal): RoomAccess => ({ ok: false, reason });

/** The gates every room shares: the switch, the capability, and young people while chatMinors is off. */
async function entry(db: D1Database, v: ChatViewer): Promise<Refusal | { youthOn: boolean }> {
	const s = await getHubSettings(db);
	if (!s.teamChat) return 'off';
	if (!v.key || !can(v.roles, 'chat.read')) return 'forbidden';
	if (!s.chatMinors && v.rota && (await isMinorNow(db, v.rota))) return 'minor';
	return { youthOn: s.youthAccount };
}

/** The thing a thread is about: does it exist, may this viewer read it, is it still open? */
async function threadAccess(
	db: D1Database,
	v: ChatViewer,
	kind: ThreadKind,
	id: string,
	youthOn: boolean
): Promise<{ ok: true; open: boolean } | { ok: false; reason: Refusal }> {
	if (kind === 'shoot') {
		const r = await db
			.prepare(`SELECT status FROM shoots WHERE id = ?`)
			.bind(id)
			.first<{ status: string }>();
		if (!r) return { ok: false, reason: 'missing' };
		if (!mayReadShootThread(v.roles)) return { ok: false, reason: 'forbidden' };
		return { ok: true, open: r.status !== 'archived' };
	}
	const e = await db
		.prepare(`SELECT team, draft, status FROM events WHERE id = ?`)
		.bind(id)
		.first<{ team: string; draft: number; status: string }>();
	if (!e) return { ok: false, reason: 'missing' };
	const team = e.team as Parameters<typeof mayReadEventThread>[1]['team'];
	if (!mayReadEventThread(v.roles, { team, draft: !!e.draft }, youthOn))
		return { ok: false, reason: 'forbidden' };
	return { ok: true, open: e.status !== 'archived' };
}

function grant(
	v: ChatViewer,
	roomId: string,
	kind: RoomKind,
	subject: { kind: ThreadKind; id: string } | null,
	open: boolean
): RoomAccess {
	return {
		ok: true,
		roomId,
		kind,
		subject,
		mayPost: open && can(v.roles, 'chat.post'),
		oversee: can(v.roles, 'chat.oversee'),
		moderate: can(v.roles, 'chat.moderate'),
		react: can(v.roles, 'chat.react')
	};
}

/** Access to the thread on one shoot or event. The page and the JSON routes both start here. */
export async function threadRoomAccess(
	db: D1Database,
	v: ChatViewer,
	kind: unknown,
	id: unknown
): Promise<RoomAccess> {
	if (!isThreadKind(kind) || !isSubjectId(id)) return no('missing');
	const gate = await entry(db, v);
	if (typeof gate === 'string') return no(gate);
	const t = await threadAccess(db, v, kind, id, gate.youthOn);
	if (!t.ok) return no(t.reason);
	return grant(v, threadRoomId(kind, id), 'thread', { kind, id }, t.open);
}

/** Access by room id, for actions that start from a message. One case per room kind. */
export async function accessForRoom(
	db: D1Database,
	v: ChatViewer,
	roomId: string
): Promise<RoomAccess> {
	const room = await db
		.prepare(`SELECT kind, subject_kind, subject_id, archived_at FROM chat_rooms WHERE id = ?`)
		.bind(roomId)
		.first<{
			kind: string;
			subject_kind: string | null;
			subject_id: string | null;
			archived_at: string | null;
		}>();
	if (!room) return no('missing');
	let a: RoomAccess;
	switch (room.kind) {
		case 'thread':
			a = await threadRoomAccess(db, v, room.subject_kind, room.subject_id);
			break;
		default:
			// Team, Sunday and custom rooms arrive in later steps; until then nothing opens them.
			return no('forbidden');
	}
	return a.ok && room.archived_at ? { ...a, mayPost: false } : a;
}

// ---------- reading ----------

export interface ThreadView {
	messages: ChatMessage[];
	/** The room's counter (what the socket nudges with). 0 before the first post. */
	rev: number;
	/** Messages after this person's read marker, from other people. */
	unread: number;
	/** The newest message this person has read (0: none). The screen draws a "New" line after it. */
	readUpTo: number;
}

/** The latest page of messages, oldest first, or those after `afterId` for a refresh. */
export async function readMessages(
	db: D1Database,
	v: ChatViewer,
	a: Extract<RoomAccess, { ok: true }>,
	afterId = 0
): Promise<ThreadView> {
	const room = await db
		.prepare(`SELECT rev FROM chat_rooms WHERE id = ?`)
		.bind(a.roomId)
		.first<{ rev: number }>();
	if (!room) return { messages: [], rev: 0, unread: 0, readUpTo: 0 };
	const { results } = await db
		.prepare(
			`SELECT id, author, body, at, taken_down_at, hidden_at FROM (
			   SELECT id, author, body, at, taken_down_at, hidden_at FROM chat_messages
			   WHERE room_id = ? AND id > ? ORDER BY id DESC LIMIT ?
			 ) ORDER BY id`
		)
		.bind(a.roomId, afterId, PAGE_SIZE)
		.all<MessageRow>();
	const read = await db
		.prepare(`SELECT last_id FROM chat_reads WHERE room_id = ? AND person = ?`)
		.bind(a.roomId, v.key)
		.first<{ last_id: number }>();
	const marker = read?.last_id ?? 0;
	const viewer = { key: v.key, oversee: a.oversee };
	return {
		messages: results.map((m) => viewMessage(m, viewer, firstNameOf)),
		rev: room.rev,
		readUpTo: marker,
		unread: results.filter(
			(m) => m.id > marker && m.author !== v.key && !m.taken_down_at && !m.hidden_at
		).length
	};
}

/** Move the person's read marker to `lastId`, never back. Clamped to the room's own newest message. */
export async function markRead(
	db: D1Database,
	v: ChatViewer,
	a: Extract<RoomAccess, { ok: true }>,
	lastId: number,
	now = new Date()
): Promise<void> {
	if (!Number.isSafeInteger(lastId) || lastId <= 0) return;
	await db
		.prepare(
			`INSERT INTO chat_reads (room_id, person, last_id, at)
			 SELECT ?1, ?2, MIN(?3, COALESCE((SELECT MAX(id) FROM chat_messages WHERE room_id = ?1), 0)), ?4
			 WHERE COALESCE((SELECT MAX(id) FROM chat_messages WHERE room_id = ?1), 0) > 0
			 ON CONFLICT (room_id, person) DO UPDATE SET
			   last_id = MAX(last_id, excluded.last_id), at = excluded.at`
		)
		.bind(a.roomId, v.key, lastId, now.toISOString())
		.run();
}

// ---------- writing ----------

export type PostOutcome =
	{ ok: true; id: number; rev: number } | { ok: false; reason: BodyProblem | 'rate' | 'closed' };

/**
 * Post one message. The room is made by its first post. ONE guarded insert holds the per-person
 * limit, so two requests at once cannot both slip past it. `a` must come from this request's
 * own access check.
 */
export async function postMessage(
	db: D1Database,
	v: ChatViewer,
	a: Extract<RoomAccess, { ok: true }>,
	raw: unknown,
	now = new Date()
): Promise<PostOutcome> {
	if (!a.mayPost) return { ok: false, reason: 'closed' };
	const cleaned = cleanBody(raw);
	if (!cleaned.ok) return { ok: false, reason: cleaned.problem };
	const at = now.toISOString();
	const since = new Date(now.getTime() - RATE_WINDOW_MS).toISOString();
	const title = a.subject ? `${a.subject.kind}:${a.subject.id}` : '';
	const [, insert] = await db.batch([
		db
			.prepare(
				`INSERT OR IGNORE INTO chat_rooms (id, kind, subject_kind, subject_id, title, created_by, created_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(a.roomId, a.kind, a.subject?.kind ?? null, a.subject?.id ?? null, title, v.key, at),
		db
			.prepare(
				`INSERT INTO chat_messages (room_id, author, body, at)
				 SELECT ?1, ?2, ?3, ?4
				 WHERE (SELECT COUNT(*) FROM chat_messages WHERE author = ?2 AND at > ?5) < ?6
				   AND (SELECT archived_at FROM chat_rooms WHERE id = ?1) IS NULL`
			)
			.bind(a.roomId, v.key, cleaned.body, at, since, RATE_PER_MINUTE)
	]);
	if (!insert.meta?.changes) {
		// Either over the limit or the room was archived in the meantime: say the likelier one.
		return { ok: false, reason: 'rate' };
	}
	const id = Number(insert.meta.last_row_id);
	const room = await db
		.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`)
		.bind(a.roomId)
		.first<{ rev: number }>();
	return { ok: true, id, rev: room?.rev ?? 0 };
}

/** Bump a room's counter after a take-down or hide, so open screens refresh. */
async function bump(db: D1Database, roomId: string): Promise<number> {
	const r = await db
		.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`)
		.bind(roomId)
		.first<{ rev: number }>();
	return r?.rev ?? 0;
}

export type ChangeOutcome = { ok: true; roomId: string; rev: number } | { ok: false };

async function roomOf(db: D1Database, messageId: number): Promise<string | null> {
	if (!Number.isSafeInteger(messageId) || messageId <= 0) return null;
	const r = await db
		.prepare(`SELECT room_id FROM chat_messages WHERE id = ?`)
		.bind(messageId)
		.first<{ room_id: string }>();
	return r?.room_id ?? null;
}

/**
 * A writer takes their OWN message down. It goes for the team and stays for leaders. Re-checks
 * that the viewer still has the room; the UPDATE itself names the author, so nobody else's
 * message can be taken down this way.
 */
export async function takeDown(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	now = new Date()
): Promise<ChangeOutcome> {
	const roomId = await roomOf(db, messageId);
	if (!roomId) return { ok: false };
	if (!(await accessForRoom(db, v, roomId)).ok) return { ok: false };
	const r = await db
		.prepare(
			`UPDATE chat_messages SET taken_down_at = ?
			 WHERE id = ? AND author = ? AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(now.toISOString(), messageId, v.key)
		.run();
	if (!r.meta?.changes) return { ok: false };
	await audit(db, v.key, 'chat.takedown', { message: messageId, room: roomId });
	return { ok: true, roomId, rev: await bump(db, roomId) };
}

/**
 * A leader (`chat.moderate`) hides a message, or brings it back. Hidden is the leaders' own mark:
 * it never touches the writer's take-down, and the words stay for `chat.oversee`.
 */
export async function setHidden(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	hide: boolean,
	now = new Date()
): Promise<ChangeOutcome> {
	if (!can(v.roles, 'chat.moderate')) return { ok: false };
	const roomId = await roomOf(db, messageId);
	if (!roomId) return { ok: false };
	if (!(await accessForRoom(db, v, roomId)).ok) return { ok: false };
	const r = hide
		? await db
				.prepare(
					`UPDATE chat_messages SET hidden_at = ?, hidden_by = ? WHERE id = ? AND hidden_at IS NULL`
				)
				.bind(now.toISOString(), v.key, messageId)
				.run()
		: await db
				.prepare(
					`UPDATE chat_messages SET hidden_at = NULL, hidden_by = NULL WHERE id = ? AND hidden_at IS NOT NULL`
				)
				.bind(messageId)
				.run();
	if (!r.meta?.changes) return { ok: false };
	await audit(db, v.key, hide ? 'chat.hide' : 'chat.unhide', { message: messageId, room: roomId });
	return { ok: true, roomId, rev: await bump(db, roomId) };
}

// ---------- the socket ----------

/** A short signed pass to watch one room's counter. Null when the sidecar secret is not set. */
export async function chatTicket(
	env: { NOTIFY_SECRET?: string },
	roomId: string
): Promise<string | null> {
	if (!env.NOTIFY_SECRET) return null;
	return signChatTicket(env.NOTIFY_SECRET, roomId);
}

/** Tell the room's open screens something changed. A counter only. Never throws. */
export async function notifyChat(
	env: { REALTIME?: Fetcher; NOTIFY_SECRET?: string },
	roomId: string,
	rev: number
): Promise<boolean> {
	if (!env.REALTIME || !env.NOTIFY_SECRET) return false;
	try {
		const res = await env.REALTIME.fetch('https://realtime/chat', {
			method: 'POST',
			headers: {
				authorization: `Bearer ${env.NOTIFY_SECRET}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify({ room: roomId, rev })
		});
		return res.ok;
	} catch (e) {
		console.error('chat notify failed', e);
		return false;
	}
}

/**
 * Should a page offer chat at all? The switch is on and this person may use it. A cheap check for
 * pages that list many things; the thread's own door (`threadRoomAccess`) decides for each one.
 */
export async function chatAvailable(db: D1Database, v: ChatViewer): Promise<boolean> {
	return typeof (await entry(db, v)) !== 'string';
}
