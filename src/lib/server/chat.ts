// Team chat on the server: the ONLY module that reads or writes the chat tables (migrations 0144
// and 0150). A spec checks that. Plan: docs/CHAT-PLAN.md; README "Team chat".
//
// Rules it keeps (CLAUDE.md "Team chat"):
//  - The person is always the viewer built from `locals` (`personKey`), never a form field.
//  - Whether a room opens at all is `accessForRoom`: off switch, a minor while chatMinors is off,
//    the capability, and then the room's OWN check (a thread asks the thing it is about, a team
//    room asks the person's team roles, the Leaders room asks `chat.oversee`). Every load and
//    action calls it again; nothing trusts the page. There is no second access path: lists,
//    mentions and notices all go through it.
//  - Nothing is deleted. A writer takes their own message down, a leader hides one; both stay for
//    leaders. Rooms are archived. Reactions are taken back (removed_at). Audit rows carry ids only.
//  - Reads only move forward; the socket carries a room id and a counter, never words.
//
// Adding a room kind (as step 3 did with `sunday`, `sundayRoom`): add it to `ROOM_KINDS` and `isRoomId` in chat.ts, write
// a resolver beside `teamRoom` that returns a `RoomAccess`, and add one branch to
// `accessForRoom`; list it in `listRooms`. Posting, threads, reactions, pins, mentions, reading,
// the ticket and the screens (`ChatRoom.svelte`) then work unchanged.
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	LEADERS_ROOM,
	MAX_CUSTOM_ROOMS,
	MAX_EMOJI,
	MAX_EMOJI_BYTES,
	MAX_GIFS,
	MAX_GIF_BYTES,
	MAX_MY_REACTIONS,
	MAX_PINS,
	MAX_REACTIONS,
	MAX_RECENT,
	PAGE_SIZE,
	RATE_PER_MINUTE,
	RATE_WINDOW_MS,
	ROOM_TEAMS,
	cleanBody,
	cleanRoomTitle,
	firstNameOf,
	isEmojiCode,
	isFileId,
	isReaction,
	isRoomId,
	isSubjectId,
	isThreadKind,
	mayManageRoom,
	mayReadEventThread,
	mayReadShootThread,
	mayReadTeamRoom,
	mentionNames,
	placeWords,
	roomLabel,
	teamRoomId,
	threadRoomId,
	viewMessage,
	type BodyProblem,
	type ChatMessage,
	type MentionItem,
	type MessageRow,
	type Reaction,
	type RoomKind,
	type ShelfGif,
	type TeamEmoji,
	type ThreadKind
} from '#lib/chat.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { audit } from './db.js';
import { getHubSettings } from './hub-settings.js';
import { isMinorNow } from './minors.js';
import { accessByEmail } from './sign-in-access.js';
import { stripLocation, walkGif } from './strip-location.js';
import { signChatTicket } from '../../../workers/realtime/src/chat.js';
import { crewFacts, crewRoomsNow, type CrewFacts } from './chat-crew.js';
import type { CrewPhase } from '#lib/service-day.js';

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
			/** The team a team or custom room belongs to; null for threads, Leaders and Everyone. */
			team: TeamId | null;
			/** The room's stored title (custom rooms), or the subject (`shoot:<id>`) for threads. */
			title: string;
			/** False when the thing is archived: the words stay, nobody adds more. */
			mayPost: boolean;
			/** chat.oversee: sees the words of taken-down and hidden messages. */
			oversee: boolean;
			moderate: boolean;
			react: boolean;
			/** May pin and unpin here (leaders anywhere, a team lead in their own team's rooms). */
			pin: boolean;
			/** A Sunday crew room only: the service it is for, from the rota mirror. Server side. */
			crew?: CrewFacts;
	  }
	| { ok: false; reason: Refusal };
export type OkAccess = Extract<RoomAccess, { ok: true }>;

const no = (reason: Refusal): RoomAccess => ({ ok: false, reason });

interface Gate {
	youthOn: boolean;
	minor: boolean;
}

/** The gates every room shares: the switch, the capability, and young people while chatMinors is off. */
async function entry(db: D1Database, v: ChatViewer): Promise<Refusal | Gate> {
	const s = await getHubSettings(db);
	if (!s.teamChat) return 'off';
	if (!v.key || !can(v.roles, 'chat.read')) return 'forbidden';
	const minor = !!v.rota && (await isMinorNow(db, v.rota));
	if (!s.chatMinors && minor) return 'minor';
	return { youthOn: s.youthAccount, minor };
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
	room: {
		id: string;
		kind: RoomKind;
		subject?: { kind: ThreadKind; id: string } | null;
		team?: TeamId | null;
		title?: string;
		pin?: boolean;
	},
	open: boolean
): OkAccess {
	return {
		ok: true,
		roomId: room.id,
		kind: room.kind,
		subject: room.subject ?? null,
		team: room.team ?? null,
		title: room.title ?? '',
		mayPost: open && can(v.roles, 'chat.post'),
		oversee: can(v.roles, 'chat.oversee'),
		moderate: can(v.roles, 'chat.moderate'),
		react: can(v.roles, 'chat.react'),
		pin: !!room.pin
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
	return grant(
		v,
		{ id: threadRoomId(kind, id), kind: 'thread', subject: { kind, id }, title: `${kind}:${id}` },
		t.open
	);
}

interface RoomRow {
	kind: string;
	team: string | null;
	title: string;
	archived_at: string | null;
}

/**
 * A team room (`team:av`): the person's team roles, which are the stored `team_members` rows plus
 * the derived AV and Creative membership (`teamsFor`), so joining the rota puts you in the room.
 * Leaders (`chat.oversee`) read every team room. Youth social only while its setting is on.
 */
function teamRoom(v: ChatViewer, roomId: string, team: TeamId, gate: Gate): RoomAccess {
	if (!mayReadTeamRoom(v.roles, team, gate.youthOn)) return no('forbidden');
	return grant(
		v,
		{ id: roomId, kind: 'team', team, title: TEAM_LABELS[team], pin: mayManageRoom(v.roles, team) },
		true
	);
}

/** The Leaders room: coordinators and admins (`chat.oversee`), and never a young person. */
function leadersRoom(v: ChatViewer, gate: Gate): RoomAccess {
	if (!can(v.roles, 'chat.oversee') || gate.minor) return no('forbidden');
	return grant(
		v,
		{ id: LEADERS_ROOM, kind: 'leaders', title: 'Leaders', pin: mayManageRoom(v.roles, null) },
		true
	);
}

/** A custom room: inside a team, that team's readers; with no team (Everyone), anyone in chat. */
function customRoom(v: ChatViewer, roomId: string, row: RoomRow, gate: Gate): RoomAccess {
	const team = (ROOM_TEAMS as readonly string[]).includes(row.team ?? '')
		? (row.team as TeamId)
		: null;
	if (team && !mayReadTeamRoom(v.roles, team, gate.youthOn)) return no('forbidden');
	return grant(
		v,
		{ id: roomId, kind: 'custom', team, title: row.title, pin: mayManageRoom(v.roles, team) },
		true
	);
}

/**
 * A Sunday crew room (`sunday:<date>:<service>`, step 3): the people in that service's slots on
 * that date (read from the mirror now, never stored), and leaders (`chat.oversee`). It opens on
 * the Wednesday before, goes read only after its pack down and archives from the Wednesday after,
 * when only leaders can still read it; `crewRoomPhase` (service-day.ts) decides each step.
 */
function sundayRoom(v: ChatViewer, f: CrewFacts | null): RoomAccess {
	if (!f || f.phase === 'early') return no('missing');
	const leader = can(v.roles, 'chat.oversee');
	const crew = !!v.rota && f.crew.includes(v.rota);
	if (!leader && (!crew || f.phase === 'archived')) return no('forbidden');
	const a = grant(
		v,
		{ id: f.roomId, kind: 'sunday', title: f.title, pin: mayManageRoom(v.roles, null) },
		f.phase === 'open'
	);
	return { ...a, crew: f };
}

/** Access by room id: the ONE door for every room kind. Lists, actions and notices start here. */
export async function accessForRoom(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	now = new Date()
): Promise<RoomAccess> {
	if (!isRoomId(roomId)) return no('missing');
	const row = await db
		.prepare(`SELECT kind, team, title, archived_at FROM chat_rooms WHERE id = ?`)
		.bind(roomId)
		.first<RoomRow>();
	let a: RoomAccess;
	if (roomId.startsWith('thread:')) {
		const [, kind, id] = roomId.split(':');
		a = await threadRoomAccess(db, v, kind, id);
	} else {
		const gate = await entry(db, v);
		if (typeof gate === 'string') return no(gate);
		if (roomId.startsWith('team:')) a = teamRoom(v, roomId, roomId.slice(5) as TeamId, gate);
		else if (roomId === LEADERS_ROOM) a = leadersRoom(v, gate);
		else if (roomId.startsWith('sunday:')) a = sundayRoom(v, await crewFacts(db, roomId, now));
		else if (row?.kind === 'custom') a = customRoom(v, roomId, row, gate);
		else return no('missing');
	}
	return a.ok && row?.archived_at ? { ...a, mayPost: false, pin: false } : a;
}

// ---------- the room list ----------

export interface RoomSummary {
	id: string;
	kind: RoomKind;
	team: TeamId | null;
	label: string;
	/** Messages in the room itself (not thread replies) since this person last read it. */
	unread: number;
	lastAt: string | null;
	/** A team room the person is not a member of: a leader reading it (shown apart). */
	overseen: boolean;
	/** A Sunday crew room: what the rail's "This Sunday" row shows. No names. */
	sunday?: { service: string; date: string; time: string | null; phase: CrewPhase };
}

export interface RoomList {
	rooms: RoomSummary[];
	/** Where this person may make a room: team ids, and 'everyone' for an Everyone room. */
	mayCreate: (TeamId | 'everyone')[];
	youthOn: boolean;
}

/**
 * Every room this person can open, each checked by `accessForRoom`, with neutral unread counts.
 * Null when chat is not open to them at all (the switch off, a minor while chatMinors is off).
 */
export async function listRooms(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<RoomList | null> {
	const gate = await entry(db, v);
	if (typeof gate === 'string') return null;
	// This Sunday's crew rooms first: each one's own door decides (crew or leader, its phase).
	const crews: OkAccess[] = [];
	for (const f of await crewRoomsNow(db, now)) {
		const a = sundayRoom(v, f);
		if (a.ok) crews.push(a);
	}
	const { results: custom } = await db
		.prepare(
			`SELECT id, kind, team, title, archived_at FROM chat_rooms
			 WHERE kind = 'custom' AND archived_at IS NULL ORDER BY title COLLATE NOCASE`
		)
		.all<RoomRow & { id: string }>();
	const ids = [...ROOM_TEAMS.map((t) => teamRoomId(t)), LEADERS_ROOM, ...custom.map((r) => r.id)];
	const shown: OkAccess[] = [];
	for (const id of ids) {
		const row = custom.find((r) => r.id === id);
		const a = id.startsWith('team:')
			? teamRoom(v, id, id.slice(5) as TeamId, gate)
			: id === LEADERS_ROOM
				? leadersRoom(v, gate)
				: row
					? customRoom(v, id, row, gate)
					: no('missing');
		if (a.ok) shown.push(a);
	}
	shown.unshift(...crews);
	const counts = await unreadIn(
		db,
		v,
		shown.map((a) => a.roomId)
	);
	const mine = new Set<string>(
		ROOM_TEAMS.filter((t) => (v.roles as readonly string[]).some((r) => r.startsWith(`${t}:`)))
	);
	const mayCreate: RoomList['mayCreate'] = ROOM_TEAMS.filter(
		(t) => (t !== 'youth' || gate.youthOn) && mayManageRoom(v.roles, t)
	);
	if (mayManageRoom(v.roles, null)) mayCreate.push('everyone');
	return {
		youthOn: gate.youthOn,
		mayCreate,
		rooms: shown.map((a) => ({
			id: a.roomId,
			kind: a.kind,
			team: a.team,
			label: roomLabel(a),
			unread: counts.get(a.roomId)?.n ?? 0,
			lastAt: counts.get(a.roomId)?.last ?? null,
			overseen: !!a.team && !mine.has(a.team),
			...(a.crew
				? {
						sunday: {
							service: a.crew.service,
							date: a.crew.date,
							time: a.crew.time,
							phase: a.crew.phase
						}
					}
				: {})
		}))
	};
}

/** Unread messages (room level, others', still shown) and the newest time, for some rooms at once. */
async function unreadIn(
	db: D1Database,
	v: ChatViewer,
	roomIds: string[]
): Promise<Map<string, { n: number; last: string | null }>> {
	const out = new Map<string, { n: number; last: string | null }>();
	if (!roomIds.length) return out;
	const marks = roomIds.map((_, i) => `?${i + 2}`).join(', ');
	const { results } = await db
		.prepare(
			`SELECT m.room_id AS room,
			        SUM(CASE WHEN m.id > COALESCE(r.last_id, 0) AND m.author != ?1 THEN 1 ELSE 0 END) AS n,
			        MAX(m.at) AS last
			 FROM chat_messages m
			 LEFT JOIN chat_reads r ON r.room_id = m.room_id AND r.person = ?1
			 WHERE m.room_id IN (${marks}) AND m.reply_to IS NULL
			   AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 GROUP BY m.room_id`
		)
		.bind(v.key, ...roomIds)
		.all<{ room: string; n: number; last: string | null }>();
	for (const r of results) out.set(r.room, { n: Number(r.n) || 0, last: r.last });
	return out;
}

/** The number beside Chat in the sidebar and More: unread room messages, a neutral count. */
export async function chatUnreadTotal(db: D1Database, v: ChatViewer): Promise<number | null> {
	try {
		const list = await listRooms(db, v);
		return list ? list.rooms.reduce((n, r) => n + r.unread, 0) : null;
	} catch {
		return null;
	}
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

const ROW_COLS = `id, author, body, at, taken_down_at, hidden_at, reply_to, pinned_at`;

/**
 * The latest page of messages, oldest first, or those after `afterId` for a refresh. In a thread
 * room (step 1) every message; in other rooms the room's own messages, each with its reply count,
 * and `root` asks for one reply thread (the root first, then its replies).
 */
export async function readMessages(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	afterId = 0,
	opts: { root?: number } = {}
): Promise<ThreadView> {
	const room = await db
		.prepare(`SELECT rev FROM chat_rooms WHERE id = ?`)
		.bind(a.roomId)
		.first<{ rev: number }>();
	if (!room) return { messages: [], rev: 0, unread: 0, readUpTo: 0 };
	const root = Number.isSafeInteger(opts.root) && (opts.root ?? 0) > 0 ? opts.root! : 0;
	const where = root
		? `room_id = ?1 AND (id = ?4 OR reply_to = ?4)`
		: a.kind === 'thread'
			? `room_id = ?1 AND ?4 = 0`
			: `room_id = ?1 AND reply_to IS NULL AND ?4 = 0`;
	const { results } = await db
		.prepare(
			`SELECT ${ROW_COLS} FROM (
			   SELECT ${ROW_COLS} FROM chat_messages
			   WHERE ${where} AND id > ?2 ORDER BY id DESC LIMIT ?3
			 ) ORDER BY id`
		)
		.bind(a.roomId, afterId, PAGE_SIZE, root)
		.all<MessageRow>();
	const read = await db
		.prepare(`SELECT last_id FROM chat_reads WHERE room_id = ? AND person = ?`)
		.bind(a.roomId, v.key)
		.first<{ last_id: number }>();
	const marker = read?.last_id ?? 0;
	const viewer = { key: v.key, oversee: a.oversee };
	const messages = results.map((m) => viewMessage(m, viewer, firstNameOf));
	await decorate(db, v, messages, a.kind !== 'thread' && !root);
	return {
		messages,
		rev: room.rev,
		readUpTo: marker,
		unread: results.filter(
			(m) => m.id > marker && m.author !== v.key && !m.taken_down_at && !m.hidden_at && !m.reply_to
		).length
	};
}

/** Reactions (first names), and for room messages their reply counts, in two queries for the page. */
async function decorate(
	db: D1Database,
	v: ChatViewer,
	messages: ChatMessage[],
	withReplies: boolean
): Promise<void> {
	const ids = messages.filter((m) => m.state === 'shown').map((m) => m.id);
	if (!ids.length) return;
	const marks = ids.map(() => '?').join(', ');
	const { results: rx } = await db
		.prepare(
			`SELECT message_id AS id, emoji, person FROM chat_reactions
			 WHERE message_id IN (${marks}) AND removed_at IS NULL ORDER BY at`
		)
		.bind(...ids)
		.all<{ id: number; emoji: string; person: string }>();
	const byMessage = new Map<number, Reaction[]>();
	for (const r of rx) {
		const list = byMessage.get(r.id) ?? [];
		let one = list.find((x) => x.emoji === r.emoji);
		if (!one) list.push((one = { emoji: r.emoji, count: 0, mine: false, names: [] }));
		one.count++;
		if (r.person === v.key) one.mine = true;
		if (one.names.length < 12) one.names.push(firstNameOf(r.person));
		byMessage.set(r.id, list);
	}
	let replies = new Map<number, { n: number; last: string }>();
	if (withReplies) {
		const { results } = await db
			.prepare(
				`SELECT reply_to AS id, COUNT(*) AS n, MAX(at) AS last FROM chat_messages
				 WHERE reply_to IN (${marks}) AND taken_down_at IS NULL AND hidden_at IS NULL
				 GROUP BY reply_to`
			)
			.bind(...ids)
			.all<{ id: number; n: number; last: string }>();
		replies = new Map(results.map((r) => [r.id, { n: Number(r.n), last: r.last }]));
	}
	for (const m of messages) {
		m.reactions = byMessage.get(m.id) ?? [];
		if (withReplies) {
			m.replies = replies.get(m.id)?.n ?? 0;
			m.lastReplyAt = replies.get(m.id)?.last ?? null;
		}
	}
}

/** Move the person's read marker to `lastId`, never back. Clamped to the room's own newest message. */
export async function markRead(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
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

/** A room's pinned messages, newest pin first. Only shown ones: a taken-down pin drops off. */
export async function listPins(db: D1Database, v: ChatViewer, a: OkAccess): Promise<ChatMessage[]> {
	const { results } = await db
		.prepare(
			`SELECT ${ROW_COLS} FROM chat_messages
			 WHERE room_id = ? AND pinned_at IS NOT NULL AND taken_down_at IS NULL AND hidden_at IS NULL
			 ORDER BY pinned_at DESC LIMIT ?`
		)
		.bind(a.roomId, MAX_PINS)
		.all<MessageRow>();
	return results.map((m) => viewMessage(m, { key: v.key, oversee: a.oversee }, firstNameOf));
}

// ---------- writing ----------

export type PostOutcome =
	| { ok: true; id: number; rev: number; mentioned: number }
	| { ok: false; reason: BodyProblem | 'rate' | 'closed' | 'gone' };

/**
 * Post one message (a reply when `replyTo` names a message in the room itself). The room is made
 * by its first post. ONE guarded insert holds the per-person limit, so two requests at once
 * cannot both slip past it. `a` must come from this request's own access check.
 */
export async function postMessage(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	raw: unknown,
	now = new Date(),
	opts: { replyTo?: unknown; adminEmails?: string } = {}
): Promise<PostOutcome> {
	if (!a.mayPost) return { ok: false, reason: 'closed' };
	const cleaned = cleanBody(raw);
	if (!cleaned.ok) return { ok: false, reason: cleaned.problem };
	let replyTo: number | null = null;
	if (opts.replyTo !== undefined && opts.replyTo !== null) {
		const r = Number(opts.replyTo);
		if (a.kind === 'thread' || !Number.isSafeInteger(r) || r <= 0)
			return { ok: false, reason: 'gone' };
		const root = await db
			.prepare(
				`SELECT id FROM chat_messages WHERE id = ? AND room_id = ? AND reply_to IS NULL
				   AND taken_down_at IS NULL AND hidden_at IS NULL`
			)
			.bind(r, a.roomId)
			.first<{ id: number }>();
		if (!root) return { ok: false, reason: 'gone' };
		replyTo = r;
	}
	const at = now.toISOString();
	const since = new Date(now.getTime() - RATE_WINDOW_MS).toISOString();
	const [, insert] = await db.batch([
		db
			.prepare(
				`INSERT OR IGNORE INTO chat_rooms (id, kind, subject_kind, subject_id, title, team, created_by, created_at)
				 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
			)
			.bind(
				a.roomId,
				a.kind,
				a.subject?.kind ?? null,
				a.subject?.id ?? null,
				a.title,
				a.team,
				v.key,
				at
			),
		db
			.prepare(
				`INSERT INTO chat_messages (room_id, author, body, at, reply_to)
				 SELECT ?1, ?2, ?3, ?4, ?7
				 WHERE (SELECT COUNT(*) FROM chat_messages WHERE author = ?2 AND at > ?5) < ?6
				   AND (SELECT archived_at FROM chat_rooms WHERE id = ?1) IS NULL`
			)
			.bind(a.roomId, v.key, cleaned.body, at, since, RATE_PER_MINUTE, replyTo)
	]);
	if (!insert.meta?.changes) {
		// Either over the limit or the room was archived in the meantime: say the likelier one.
		return { ok: false, reason: 'rate' };
	}
	const id = Number(insert.meta.last_row_id);
	const mentioned = await storeMentions(db, v, a, id, cleaned.body, at, opts.adminEmails);
	const room = await db
		.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`)
		.bind(a.roomId)
		.first<{ rev: number }>();
	return { ok: true, id, rev: room?.rev ?? 0, mentioned };
}

/**
 * @First mentions: each name is matched to Roster people by first name, and a person is noted only
 * if `accessForRoom` lets THEM open this room (built from their own sign-in access, the same rule
 * as every request). Never the writer, at most MAX_MENTIONS names. Never throws: a mention that
 * cannot be resolved is just words.
 */
async function storeMentions(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	body: string,
	at: string,
	adminEmails: string | undefined
): Promise<number> {
	const names = mentionNames(body);
	if (!names.length) return 0;
	let stored = 0;
	try {
		for (const name of names) {
			const { results } = await db
				.prepare(
					`SELECT rota, email FROM people
					 WHERE email != '' AND (lower(trim(rota)) = ?1 OR lower(trim(rota)) LIKE ?1 || ' %')
					 LIMIT 6`
				)
				.bind(name)
				.all<{ rota: string; email: string }>();
			for (const p of results) {
				if (p.rota === v.key) continue;
				const acc = await accessByEmail(db, p.email, adminEmails);
				if (!acc) continue;
				const them: ChatViewer = { key: p.rota, rota: p.rota, roles: acc.roles };
				if (!(await accessForRoom(db, them, a.roomId)).ok) continue;
				const r = await db
					.prepare(
						`INSERT OR IGNORE INTO chat_mentions (message_id, person, room_id, at) VALUES (?, ?, ?, ?)`
					)
					.bind(messageId, p.rota, a.roomId, at)
					.run();
				stored += r.meta?.changes ? 1 : 0;
			}
		}
	} catch (e) {
		console.error('chat mentions failed', e);
	}
	return stored;
}

/** Remember an emoji the person used (picker, reaction), for their Recent row. D1, never localStorage. */
export async function useEmoji(
	db: D1Database,
	v: ChatViewer,
	emoji: unknown,
	now = new Date()
): Promise<boolean> {
	if (!v.key || !isReaction(emoji) || !(await chatAvailable(db, v))) return false;
	await db
		.prepare(
			`INSERT INTO chat_emoji_recent (person, emoji, uses, used_at) VALUES (?, ?, 1, ?)
			 ON CONFLICT (person, emoji) DO UPDATE SET uses = uses + 1, used_at = excluded.used_at`
		)
		.bind(v.key, emoji, now.toISOString())
		.run();
	return true;
}

/** The person's own recent emoji, newest first. */
export async function recentEmoji(db: D1Database, v: ChatViewer): Promise<string[]> {
	if (!v.key) return [];
	const { results } = await db
		.prepare(`SELECT emoji FROM chat_emoji_recent WHERE person = ? ORDER BY used_at DESC LIMIT ?`)
		.bind(v.key, MAX_RECENT)
		.all<{ emoji: string }>();
	return results.map((r) => r.emoji);
}

/**
 * Add or take back one reaction. The message must be shown and the person able to open its room
 * with `chat.react`. Limits hold in the guarded insert. A team emoji must be on the shelf.
 */
export async function react(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	emoji: unknown,
	on: boolean,
	now = new Date()
): Promise<ChangeOutcome> {
	if (!isReaction(emoji)) return { ok: false };
	const roomId = await roomOf(db, messageId);
	if (!roomId) return { ok: false };
	const a = await accessForRoom(db, v, roomId);
	if (!a.ok || !a.react) return { ok: false };
	const msg = await db
		.prepare(`SELECT taken_down_at, hidden_at FROM chat_messages WHERE id = ?`)
		.bind(messageId)
		.first<{ taken_down_at: string | null; hidden_at: string | null }>();
	if (!msg || msg.taken_down_at || msg.hidden_at) return { ok: false };
	const at = now.toISOString();
	if (on) {
		const code = /^:([a-z0-9_]{2,24}):$/.exec(emoji)?.[1];
		if (code) {
			const known = await db
				.prepare(`SELECT 1 AS ok FROM chat_emoji WHERE code = ? AND archived_at IS NULL`)
				.bind(code)
				.first();
			if (!known) return { ok: false };
		}
		const r = await db
			.prepare(
				`INSERT INTO chat_reactions (message_id, person, emoji, at)
				 SELECT ?1, ?2, ?3, ?4
				 WHERE (SELECT COUNT(DISTINCT emoji) FROM chat_reactions
				        WHERE message_id = ?1 AND removed_at IS NULL AND emoji != ?3) < ?5
				   AND (SELECT COUNT(*) FROM chat_reactions
				        WHERE message_id = ?1 AND person = ?2 AND removed_at IS NULL AND emoji != ?3) < ?6
				 ON CONFLICT (message_id, person, emoji) DO UPDATE SET removed_at = NULL, at = excluded.at
				   WHERE removed_at IS NOT NULL`
			)
			.bind(messageId, v.key, emoji, at, MAX_REACTIONS, MAX_MY_REACTIONS)
			.run();
		if (!r.meta?.changes) return { ok: false };
		await useEmoji(db, v, emoji, now);
	} else {
		const r = await db
			.prepare(
				`UPDATE chat_reactions SET removed_at = ?
				 WHERE message_id = ? AND person = ? AND emoji = ? AND removed_at IS NULL`
			)
			.bind(at, messageId, v.key, emoji)
			.run();
		if (!r.meta?.changes) return { ok: false };
	}
	return { ok: true, roomId, rev: await bump(db, roomId) };
}

/** Pin or unpin a message in the room itself (not a reply). Leaders, or the team's lead. Audited. */
export async function setPinned(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	pin: boolean,
	now = new Date()
): Promise<ChangeOutcome> {
	const roomId = await roomOf(db, messageId);
	if (!roomId) return { ok: false };
	const a = await accessForRoom(db, v, roomId);
	if (!a.ok || !a.pin) return { ok: false };
	const r = pin
		? await db
				.prepare(
					`UPDATE chat_messages SET pinned_at = ?1, pinned_by = ?2
					 WHERE id = ?3 AND pinned_at IS NULL AND reply_to IS NULL
					   AND taken_down_at IS NULL AND hidden_at IS NULL
					   AND (SELECT COUNT(*) FROM chat_messages WHERE room_id = ?4 AND pinned_at IS NOT NULL
					        AND taken_down_at IS NULL AND hidden_at IS NULL) < ?5`
				)
				.bind(now.toISOString(), v.key, messageId, roomId, MAX_PINS)
				.run()
		: await db
				.prepare(
					`UPDATE chat_messages SET pinned_at = NULL, pinned_by = NULL
					 WHERE id = ? AND pinned_at IS NOT NULL`
				)
				.bind(messageId)
				.run();
	if (!r.meta?.changes) return { ok: false };
	await audit(db, v.key, pin ? 'chat.pin' : 'chat.unpin', { message: messageId, room: roomId });
	return { ok: true, roomId, rev: await bump(db, roomId) };
}

// ---------- custom rooms ----------

export type RoomOutcome = { ok: true; id: string } | { ok: false; message: string };

/**
 * Make a custom room: inside a team (a lead of that team, or a leader) or for Everyone (leaders
 * only). The title is plain text; it never reaches a phone notification (`placeWords`).
 */
export async function createRoom(
	db: D1Database,
	v: ChatViewer,
	input: { team: unknown; title: unknown },
	now = new Date()
): Promise<RoomOutcome> {
	const gate = await entry(db, v);
	if (typeof gate === 'string') return { ok: false, message: 'Chat is not open to you.' };
	const team =
		input.team === 'everyone'
			? null
			: (ROOM_TEAMS as readonly unknown[]).includes(input.team) &&
				  (input.team !== 'youth' || gate.youthOn)
				? (input.team as TeamId)
				: undefined;
	if (team === undefined) return { ok: false, message: 'Choose a team.' };
	if (!mayManageRoom(v.roles, team))
		return { ok: false, message: 'You can make rooms in your own team only.' };
	const title = cleanRoomTitle(input.title);
	if (!title) return { ok: false, message: 'Give the room a name of 2 to 40 characters.' };
	const count = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM chat_rooms WHERE kind = 'custom' AND archived_at IS NULL
			   AND team IS ?`
		)
		.bind(team)
		.first<{ n: number }>();
	if ((count?.n ?? 0) >= MAX_CUSTOM_ROOMS)
		return { ok: false, message: 'That team has as many rooms as it can hold. Archive one first.' };
	const id = `room:${hex(6)}`;
	await db
		.prepare(
			`INSERT INTO chat_rooms (id, kind, title, team, created_by, created_at)
			 VALUES (?, 'custom', ?, ?, ?, ?)`
		)
		.bind(id, title, team, v.key, now.toISOString())
		.run();
	await audit(db, v.key, 'chat.room.create', { room: id, team: team ?? 'everyone' });
	return { ok: true, id };
}

/** Archive a custom room: it leaves the list, its messages stay for leaders. Never deleted. */
export async function archiveRoom(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	now = new Date()
): Promise<boolean> {
	if (!/^room:/.test(roomId) || !isRoomId(roomId)) return false;
	const a = await accessForRoom(db, v, roomId);
	if (!a.ok || !mayManageRoom(v.roles, a.team)) return false;
	const r = await db
		.prepare(
			`UPDATE chat_rooms SET archived_at = ? WHERE id = ? AND kind = 'custom' AND archived_at IS NULL`
		)
		.bind(now.toISOString(), roomId)
		.run();
	if (!r.meta?.changes) return false;
	await audit(db, v.key, 'chat.room.archive', { room: roomId });
	return true;
}

// ---------- mentions and replies ----------

const clipBody = (s: string, n = 140) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * The person's own "Mentions and replies": messages naming them and replies to their messages,
 * newest first, each re-checked by `accessForRoom` (a room they left drops out). First names only.
 */
export async function mentionsAndReplies(
	db: D1Database,
	v: ChatViewer,
	opts: { since?: string; limit?: number; mentionsOnly?: boolean } = {}
): Promise<(MentionItem & { place: string })[]> {
	if (!v.key || typeof (await entry(db, v)) === 'string') return [];
	const since = opts.since ?? '0000';
	const limit = Math.min(opts.limit ?? 40, 80);
	type Row = MessageRow & { room_id: string };
	const { results: mentions } = await db
		.prepare(
			`SELECT m.id, m.room_id, m.author, m.body, m.at, m.reply_to, m.taken_down_at, m.hidden_at
			 FROM chat_mentions x JOIN chat_messages m ON m.id = x.message_id
			 WHERE x.person = ? AND m.at >= ? AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 ORDER BY m.id DESC LIMIT ?`
		)
		.bind(v.key, since, limit)
		.all<Row>();
	const replies = opts.mentionsOnly
		? []
		: (
				await db
					.prepare(
						`SELECT r.id, r.room_id, r.author, r.body, r.at, r.reply_to, r.taken_down_at, r.hidden_at
						 FROM chat_messages r JOIN chat_messages p ON p.id = r.reply_to
						 WHERE p.author = ?1 AND r.author != ?1 AND r.at >= ?2
						   AND r.taken_down_at IS NULL AND r.hidden_at IS NULL
						 ORDER BY r.id DESC LIMIT ?3`
					)
					.bind(v.key, since, limit)
					.all<Row>()
			).results;
	const seen = new Set<number>();
	const rooms = new Map<string, RoomAccess>();
	const out: (MentionItem & { place: string })[] = [];
	const rows = [
		...mentions.map((m) => ({ m, kind: 'mention' as const })),
		...replies.map((m) => ({ m, kind: 'reply' as const }))
	];
	for (const { m, kind } of rows) {
		if (seen.has(m.id)) continue;
		seen.add(m.id);
		if (!rooms.has(m.room_id)) rooms.set(m.room_id, await accessForRoom(db, v, m.room_id));
		const a = rooms.get(m.room_id)!;
		if (!a.ok) continue;
		out.push({
			kind,
			room: m.room_id,
			roomLabel: roomLabel(a),
			place: placeWords(a),
			who: firstNameOf(m.author),
			body: clipBody(m.body),
			at: m.at,
			id: m.id,
			root: m.reply_to ?? null
		});
	}
	return out.sort((x, y) => y.id - x.id).slice(0, limit);
}

/** Where a mention or reply opens: its room, and its thread when it is a reply. */
export function mentionHref(i: Pick<MentionItem, 'room' | 'id' | 'root'>): string {
	if (i.room.startsWith('thread:')) return '/my/chat';
	const base = `/my/chat/r/${encodeURIComponent(i.room)}`;
	return i.root ? `${base}?thread=${i.root}#m${i.id}` : `${base}#m${i.id}`;
}

// ---------- the team emoji and GIF shelf ----------

const hex = (bytes: number) =>
	[...crypto.getRandomValues(new Uint8Array(bytes))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');

/** The file's real type from its first bytes; the name and the browser's word are never trusted. */
function sniff(b: Uint8Array): 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | null {
	const a = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
	if (b.length > 8 && b[0] === 0x89 && a(1, 3) === 'PNG') return 'image/png';
	if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
	if (b.length > 12 && a(0, 4) === 'RIFF' && a(8, 4) === 'WEBP') return 'image/webp';
	if (b.length > 6 && /^GIF8[79]a$/.test(a(0, 6))) return 'image/gif';
	return null;
}

const fileUrl = (id: string) => `/my/chat/files/${id}`;

export interface Shelf {
	emoji: TeamEmoji[];
	gifs: ShelfGif[];
}

/** The team emoji and the GIF shelf, for anyone chat is open to. Archived ones are left out. */
export async function listShelf(db: D1Database): Promise<Shelf> {
	const [e, g] = await Promise.all([
		db
			.prepare(
				`SELECT id, code, label FROM chat_emoji WHERE archived_at IS NULL ORDER BY code LIMIT ?`
			)
			.bind(MAX_EMOJI)
			.all<{ id: string; code: string; label: string }>(),
		db
			.prepare(
				`SELECT id, title, width, height, loop_ms FROM chat_gifs WHERE archived_at IS NULL
				 ORDER BY created_at DESC LIMIT ?`
			)
			.bind(MAX_GIFS)
			.all<{ id: string; title: string; width: number; height: number; loop_ms: number }>()
	]);
	return {
		emoji: e.results.map((r) => ({ code: r.code, label: r.label, url: fileUrl(r.id) })),
		gifs: g.results.map((r) => ({
			id: r.id,
			title: r.title,
			url: fileUrl(r.id),
			width: r.width,
			height: r.height,
			loopMs: r.loop_ms
		}))
	};
}

/** The shelf as a leader manages it: ids too, so one can be archived. */
export async function shelfForManage(
	db: D1Database
): Promise<{ emoji: (TeamEmoji & { id: string })[]; gifs: ShelfGif[] }> {
	const { results } = await db
		.prepare(`SELECT id, code, label FROM chat_emoji WHERE archived_at IS NULL ORDER BY code`)
		.all<{ id: string; code: string; label: string }>();
	return {
		emoji: results.map((r) => ({ id: r.id, code: r.code, label: r.label, url: fileUrl(r.id) })),
		gifs: (await listShelf(db)).gifs
	};
}

export type ShelfOutcome = { ok: true; id: string } | { ok: false; message: string };

const cleanLabel = (raw: unknown) => {
	const t = (typeof raw === 'string' ? raw : '').replace(/\s+/g, ' ').trim();
	return t.length >= 1 && t.length <= 40 ? t : null;
};

/**
 * A leader (`chat.moderate`) adds a team emoji: PNG, JPEG or WebP (still pictures only, so nothing
 * moves under reduced motion), at most MAX_EMOJI_BYTES, location stripped before it is stored in
 * R2 under `chat/emoji/`. Its `:code:` is unique for good: an archived code is not reused.
 */
export async function addEmoji(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	input: { code: unknown; label: unknown; bytes: Uint8Array },
	now = new Date()
): Promise<ShelfOutcome> {
	if (!can(v.roles, 'chat.moderate') || !(await chatAvailable(db, v)))
		return { ok: false, message: 'Only leaders add team emoji.' };
	const code = typeof input.code === 'string' ? input.code.trim().replace(/^:|:$/g, '') : '';
	if (!isEmojiCode(code))
		return { ok: false, message: 'Use 2 to 24 lower case letters, digits or _ for the name.' };
	const label = cleanLabel(input.label) ?? code.replace(/_/g, ' ');
	if (!input.bytes.length || input.bytes.length > MAX_EMOJI_BYTES)
		return { ok: false, message: 'Keep the picture under 256 KB.' };
	const mime = sniff(input.bytes);
	if (mime !== 'image/png' && mime !== 'image/jpeg' && mime !== 'image/webp')
		return { ok: false, message: 'Use a PNG, JPEG or WebP picture.' };
	const used = await db
		.prepare(`SELECT archived_at FROM chat_emoji WHERE code = ?`)
		.bind(code)
		.first();
	if (used) return { ok: false, message: 'That name is taken. Pick another.' };
	const count = await db
		.prepare(`SELECT COUNT(*) AS n FROM chat_emoji WHERE archived_at IS NULL`)
		.first<{ n: number }>();
	if ((count?.n ?? 0) >= MAX_EMOJI)
		return { ok: false, message: 'The shelf is full. Archive one first.' };
	const { bytes } = stripLocation(mime, input.bytes);
	const id = `e_${hex(8)}`;
	const key = `chat/emoji/${id}`;
	await bucket.put(key, bytes, { httpMetadata: { contentType: mime } });
	await db
		.prepare(
			`INSERT INTO chat_emoji (id, code, label, r2_key, mime, created_by, created_at)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, code, label, key, mime, v.key, now.toISOString())
		.run();
	await audit(db, v.key, 'chat.emoji.add', { id });
	return { ok: true, id };
}

/**
 * A leader adds a GIF to the shelf: a real GIF, at most MAX_GIF_BYTES and 1600px a side, its
 * comment and XMP blocks dropped (`stripLocation`), stored in R2 under `chat/gifs/` with its size
 * and one loop's length, so readers can stop it after a few loops.
 */
export async function addGif(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	input: { title: unknown; bytes: Uint8Array },
	now = new Date()
): Promise<ShelfOutcome> {
	if (!can(v.roles, 'chat.moderate') || !(await chatAvailable(db, v)))
		return { ok: false, message: 'Only leaders add GIFs.' };
	const title = cleanLabel(input.title);
	if (!title) return { ok: false, message: 'Give the GIF a short name, up to 40 characters.' };
	if (!input.bytes.length || input.bytes.length > MAX_GIF_BYTES)
		return { ok: false, message: 'Keep the GIF under 4 MB.' };
	if (sniff(input.bytes) !== 'image/gif') return { ok: false, message: 'Use a GIF file.' };
	const facts = walkGif(input.bytes)?.facts;
	if (!facts || !facts.frames || !facts.width || !facts.height)
		return { ok: false, message: 'That GIF could not be read.' };
	if (facts.width > 1600 || facts.height > 1600)
		return { ok: false, message: 'Keep the GIF under 1600 pixels a side.' };
	const count = await db
		.prepare(`SELECT COUNT(*) AS n FROM chat_gifs WHERE archived_at IS NULL`)
		.first<{ n: number }>();
	if ((count?.n ?? 0) >= MAX_GIFS)
		return { ok: false, message: 'The shelf is full. Archive one first.' };
	const { bytes } = stripLocation('image/gif', input.bytes);
	const id = `g_${hex(8)}`;
	const key = `chat/gifs/${id}`;
	await bucket.put(key, bytes, { httpMetadata: { contentType: 'image/gif' } });
	await db
		.prepare(
			`INSERT INTO chat_gifs (id, title, r2_key, mime, width, height, loop_ms, bytes, created_by, created_at)
			 VALUES (?, ?, ?, 'image/gif', ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			title,
			key,
			facts.width,
			facts.height,
			facts.loopMs,
			bytes.length,
			v.key,
			now.toISOString()
		)
		.run();
	await audit(db, v.key, 'chat.gif.add', { id });
	return { ok: true, id };
}

/** Archive a team emoji or shelf GIF: off the shelf, the file stays so old messages still draw. */
export async function archiveShelfItem(
	db: D1Database,
	v: ChatViewer,
	id: unknown,
	now = new Date()
): Promise<boolean> {
	if (!can(v.roles, 'chat.moderate') || !isFileId(id) || !(await chatAvailable(db, v)))
		return false;
	const table = id.startsWith('e_') ? 'chat_emoji' : 'chat_gifs';
	const r = await db
		.prepare(`UPDATE ${table} SET archived_at = ? WHERE id = ? AND archived_at IS NULL`)
		.bind(now.toISOString(), id)
		.run();
	if (!r.meta?.changes) return false;
	await audit(db, v.key, 'chat.shelf.archive', { id });
	return true;
}

/** One shelf file for someone chat is open to. Never public; archived ones still draw in old messages. */
export async function chatFile(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	id: unknown
): Promise<{ body: ReadableStream; mime: string } | null> {
	if (!isFileId(id) || !(await chatAvailable(db, v))) return null;
	const row = await db
		.prepare(
			id.startsWith('e_')
				? `SELECT r2_key, mime FROM chat_emoji WHERE id = ?`
				: `SELECT r2_key, mime FROM chat_gifs WHERE id = ?`
		)
		.bind(id)
		.first<{ r2_key: string; mime: string }>();
	if (!row) return null;
	const obj = await bucket.get(row.r2_key);
	return obj ? { body: obj.body, mime: row.mime } : null;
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

/** A crew room link for This Sunday and the /my ticket. No names, no words. */
export interface CrewLink {
	id: string;
	service: string;
	date: string;
	time: string | null;
	phase: CrewPhase;
	/** The person is in the crew (not only a leader reading it). */
	mine: boolean;
}

/**
 * The crew rooms this person may open right now, for the links on This Sunday and the /my
 * ticket. Empty while chat is off or closed to them; each room's own door decides. Never throws.
 */
export async function crewLinksFor(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<CrewLink[]> {
	try {
		if (typeof (await entry(db, v)) === 'string') return [];
		const out: CrewLink[] = [];
		for (const f of await crewRoomsNow(db, now)) {
			if (!sundayRoom(v, f).ok) continue;
			out.push({
				id: f.roomId,
				service: f.service,
				date: f.date,
				time: f.time,
				phase: f.phase,
				mine: !!v.rota && f.crew.includes(v.rota)
			});
		}
		return out;
	} catch (e) {
		console.error('crew links failed', e);
		return [];
	}
}
