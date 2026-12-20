// Team chat, build B (docs/CHAT-NEXT-PLAN.md 1b, 1c, section 4): what chat tells a person, and the
// small things that belong to one person (saved messages, a status, a muted person). With
// server/chat.ts it is the only file that reads the message tables; chat.spec.ts names both.
//
// Rules it keeps (docs/FEATURE-RULES.md "Team chat"):
//  - Every item is built from rooms `listRooms` returned for THIS viewer (each already passed
//    `accessForRoom`), so a notice never names a room the person can no longer open. Saved
//    messages are re-checked with `accessForRoom` when shown.
//  - The person's own level and mute decide what lands (`levelPasses`, chat-prefs.ts). Nothing
//    reaches someone who muted the writer. Reading a room clears its items (the read marker).
//  - Words that leave the hub in a push are the PLACE only (push-rules.ts); the first name and
//    the first words are for the hub's own screens. Nothing here sends anything.
//  - Hub lines (author `hub`, build C) never land: they are calm rows in the room only, never
//    a For you item or a push.
//  - Nothing is deleted: a saved message or a muted person taken back keeps its row.
import { can } from '#lib/capabilities.js';
import { firstNameOf, placeWords, snippetOf } from '#lib/chat.js';
import { isPrivateHubRoom } from '#lib/chat-hub.js';
import type { TeamId } from '#lib/teams.js';
import { levelFor, levelPasses, muted, type ChatReach } from '#lib/chat-prefs.js';
import { cleanStatusEmoji, pauseUntil, paused, statusLive, statusUntil } from '#lib/chat-quiet.js';
import { churchTime } from '#lib/push-rules.js';
import { MAX_STATUS, STATUS_WORDS, cleanStatus } from '#lib/chat-status.js';
import { audit } from './db.js';
import {
	accessForRoom,
	chatPrefsOf,
	listRooms,
	postMessage,
	roomPrefsFor,
	type ChatViewer,
	type RoomPref
} from './chat.js';

const DAY_MS = 86_400_000;
/** How far back an unread message still makes an item. */
export const NOTIFY_DAYS = 14;
const MAX_MESSAGES = 300;

const clip = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const words = (body: string, n = 120) => clip(snippetOf(body, n + 20), n);
const roomHref = (room: string, id: number) => `/my/chat/r/${encodeURIComponent(room)}#m${id}`;

/** A For you draft as chat makes it (for-you.ts adds read state and priority). */
export interface ChatDraft {
	kind:
		'chat-mention' | 'chat-reply' | 'chat-dm' | 'chat-room' | 'chat-announcement' | 'chat-digest';
	/** `<kind>:<newest message id>:<place>|<room id>`: the place is all a phone may be told. */
	key: string;
	at: string;
	title: string;
	detail: string;
	href: string;
}

/** One unread message that passed the person's level and mute. */
export interface Landed {
	id: number;
	room: string;
	roomLabel: string;
	place: string;
	dm: boolean;
	reach: ChatReach;
	who: string;
	body: string;
	at: string;
	root: number | null;
}

export interface Unread {
	landed: Landed[];
	drafts: ChatDraft[];
}

interface MessageRow {
	id: number;
	room_id: string;
	author: string;
	body: string;
	at: string;
	reply_to: number | null;
	pinned_at: string | null;
	announced_at: string | null;
	ment: number | null;
	parent_author: string | null;
}

const EMPTY: Unread = { landed: [], drafts: [] };

/** The people this person has muted for themselves (keys). */
export async function mutedKeys(db: D1Database, v: ChatViewer): Promise<Set<string>> {
	if (!v.key) return new Set();
	const { results } = await db
		.prepare(`SELECT muted FROM chat_person_mutes WHERE person = ? AND removed_at IS NULL`)
		.bind(v.key)
		.all<{ muted: string }>();
	return new Set(results.map((r) => r.muted));
}

/** Which kind of a message it is to this reader, strongest first. */
export function reachOf(
	m: Pick<MessageRow, 'ment' | 'parent_author' | 'announced_at' | 'pinned_at'>,
	me: string
): ChatReach {
	if (m.ment) return 'mention';
	if (m.parent_author && m.parent_author === me) return 'reply';
	if (m.announced_at) return 'announcement';
	if (m.pinned_at) return 'pinned';
	return 'plain';
}

/** In an ask thread or a direct message a plain answer IS the reply: it must land. */
const conversational = (kind: string) => kind === 'ask' || kind === 'dm';

const memo = new WeakMap<object, Promise<Unread>>();

/**
 * Everything unread that lands for this person, as For you drafts, one pass: the rooms come from
 * `listRooms` (each opened by its own door), the messages from one query after each room's read
 * marker. `owner` (the request) lets the six sources share one pass.
 */
export function chatUnread(
	db: D1Database,
	v: ChatViewer,
	now = new Date(),
	owner?: object
): Promise<Unread> {
	if (owner && memo.has(owner)) return memo.get(owner)!;
	const p = compute(db, v, now).catch((e) => {
		console.error('chat unread failed', e);
		return EMPTY;
	});
	if (owner) memo.set(owner, p);
	return p;
}

async function compute(db: D1Database, v: ChatViewer, now: Date): Promise<Unread> {
	if (!v.key) return EMPTY;
	// The person's own settings need nothing from the rooms, so only the messages wait for them.
	const mineP = Promise.all([
		chatPrefsOf(db, v.key),
		roomPrefsFor(db, v),
		mutedKeys(db, v),
		isQuiet(db, v.key, now)
	]);
	mineP.catch(() => {}); // awaited below; never an unhandled rejection before that
	const list = await listRooms(db, v, now, undefined, { counted: false });
	if (!list) return EMPTY;
	const rooms = new Map<string, { id: string; kind: string; team: TeamId | null; label: string }>();
	for (const r of list.rooms)
		rooms.set(r.id, { id: r.id, kind: r.kind, team: r.team, label: r.label });
	for (const d of list.dms ?? [])
		rooms.set(d.id, { id: d.id, kind: 'dm', team: null, label: d.label });
	if (!rooms.size) return EMPTY;
	const since = new Date(now.getTime() - NOTIFY_DAYS * DAY_MS).toISOString();
	const [[prefs, roomPrefs, mutes, quiet], rows] = await Promise.all([
		mineP,
		db
			.prepare(
				`SELECT m.id, m.room_id, m.author, m.body, m.at, m.reply_to, m.pinned_at, m.announced_at,
				        (SELECT 1 FROM chat_mentions x WHERE x.message_id = m.id AND x.person = ?1) AS ment,
				        (SELECT p.author FROM chat_messages p WHERE p.id = m.reply_to) AS parent_author
				 FROM chat_messages m
				 LEFT JOIN chat_reads r ON r.room_id = m.room_id AND r.person = ?1
				 WHERE m.room_id IN (SELECT value FROM json_each(?2)) AND m.author != ?1
				   AND m.author != 'hub'
				   AND m.id > COALESCE(r.last_id, 0) AND m.at >= ?3
				   AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
				 ORDER BY m.id DESC LIMIT ?4`
			)
			.bind(v.key, JSON.stringify([...rooms.keys()]), since, MAX_MESSAGES)
			.all<MessageRow>()
			.then((r) => r.results)
	]);
	const landed: Landed[] = [];
	for (const m of rows) {
		const room = rooms.get(m.room_id);
		if (!room || mutes.has(m.author)) continue;
		const pref = roomPrefs[m.room_id];
		if (muted(pref?.muteUntil, now)) continue;
		const dm = room.kind === 'dm';
		const level = levelFor(prefs, pref, dm);
		let reach = reachOf(m, v.key);
		// A plain answer in an ask thread or a direct message is a reply to you.
		if (reach === 'plain' && conversational(room.kind)) reach = dm ? 'plain' : 'reply';
		if (!levelPasses(level, reach, quiet)) continue;
		landed.push({
			id: m.id,
			room: m.room_id,
			roomLabel: room.label,
			place: placeWords({ kind: room.kind, team: room.team }),
			dm,
			reach,
			who: firstNameOf(m.author),
			// #prayer (build C): its words never leave the room, not even in a notice.
			body: isPrivateHubRoom(m.room_id) ? 'A new message' : words(m.body),
			at: m.at,
			root: m.reply_to
		});
	}
	return { landed, drafts: draftsFrom(landed) };
}

/** Group what landed into items: a message each for mentions and announcements, a room each for the rest. */
export function draftsFrom(landed: readonly Landed[]): ChatDraft[] {
	const out: ChatDraft[] = [];
	const groups = new Map<string, Landed[]>();
	for (const m of landed) {
		if (m.reach === 'mention' && !m.dm) {
			out.push({
				kind: 'chat-mention',
				key: `chat-mention:${m.id}:${m.place}|${m.room}`,
				at: m.at,
				title: `You were mentioned ${m.place}`,
				detail: `${m.who}: ${m.body}`,
				href: roomHref(m.room, m.id)
			});
		} else if (m.reach === 'announcement' && !m.dm) {
			out.push({
				kind: 'chat-announcement',
				key: `chat-announcement:${m.id}:${m.place}|${m.room}`,
				at: m.at,
				title: `Announcement ${m.place}`,
				detail: `${m.who}: ${m.body}`,
				href: roomHref(m.room, m.id)
			});
		} else {
			const kind = m.dm ? 'chat-dm' : m.reach === 'reply' ? 'chat-reply' : 'chat-room';
			const k = `${kind}|${m.room}`;
			groups.set(k, [...(groups.get(k) ?? []), m]);
		}
	}
	for (const [k, list] of groups) {
		const kind = k.split('|')[0] as 'chat-dm' | 'chat-reply' | 'chat-room';
		// `landed` is newest first, so the first is the newest.
		const last = list[0];
		const n = list.length;
		const many = (one: string, more: string) => (n === 1 ? one : `${n} ${more}`);
		out.push({
			kind,
			key: `${kind}:${last.id}:${last.place}|${last.room}`,
			at: last.at,
			title:
				kind === 'chat-dm'
					? n === 1
						? `${last.who} sent a direct message`
						: `${n} new direct messages`
					: kind === 'chat-reply'
						? `${many('New reply', 'new replies')} ${last.place}`
						: `${many('New message', 'new messages')} ${last.place}`,
			detail: `${last.who}: ${last.body}`,
			href: roomHref(last.room, last.id)
		});
	}
	return out.sort((a, b) => b.at.localeCompare(a.at));
}

/** The drafts of one kind for For you. */
export async function chatDraftsOf(
	kind: ChatDraft['kind'],
	db: D1Database,
	v: ChatViewer,
	now: Date,
	owner?: object
): Promise<ChatDraft[]> {
	if (kind === 'chat-digest') return digestFor(db, v, now, owner);
	return (await chatUnread(db, v, now, owner)).drafts.filter((d) => d.kind === kind);
}

// ---------- the in-hub toast ----------

export interface ChatToast {
	id: number;
	room: string;
	href: string;
	who: string;
	words: string;
	place: string;
	at: string;
}

/** Messages that landed after `after` (an id): for a toast while the person is elsewhere in the hub. */
export async function chatToastsAfter(
	db: D1Database,
	v: ChatViewer,
	after: number,
	now = new Date()
): Promise<{ toasts: ChatToast[]; newest: number; sounds: boolean }> {
	const [{ landed }, prefs] = await Promise.all([chatUnread(db, v, now), chatPrefsOf(db, v.key)]);
	// A negative `after` is the baseline probe: say where the newest is, toast nothing.
	const fresh = after < 0 ? [] : landed.filter((m) => m.id > after).sort((a, b) => a.id - b.id);
	const newest = landed.reduce((n, m) => Math.max(n, m.id), Math.max(after, 0));
	return {
		newest,
		sounds: prefs.sounds,
		toasts: fresh.slice(-3).map((m) => ({
			id: m.id,
			room: m.room,
			href: roomHref(m.room, m.id),
			who: m.who,
			words: m.body,
			place: m.place,
			at: m.at
		}))
	};
}

/** The newest message id the person could be told about: where the toast poll starts. */
export async function chatNewestId(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<number> {
	return (await chatUnread(db, v, now)).landed.reduce((n, m) => Math.max(n, m.id), 0);
}

// ---------- mark everything read ----------

/** Move every room's read marker (rooms and direct messages) to its newest message. */
export async function markAllRead(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<number> {
	const list = await listRooms(db, v, now);
	if (!list) return 0;
	const ids = [
		...list.rooms.filter((r) => r.unread > 0).map((r) => r.id),
		...(list.dms ?? []).filter((d) => d.unread > 0).map((d) => d.id)
	];
	if (!ids.length) return 0;
	await db.batch(
		ids.map((id) =>
			db
				.prepare(
					`INSERT INTO chat_reads (room_id, person, last_id, at)
					 SELECT ?1, ?2, MAX(id), ?3 FROM chat_messages WHERE room_id = ?1 HAVING MAX(id) IS NOT NULL
					 ON CONFLICT (room_id, person) DO UPDATE SET
					   last_id = MAX(last_id, excluded.last_id), at = excluded.at`
				)
				.bind(id, v.key, now.toISOString())
		)
	);
	return ids.length;
}

// ---------- the Monday digest ----------

/** Monday to Wednesday (church time) the digest shows once per week; after that it goes. */
export function digestWeek(now: Date): string | null {
	const t = churchTime(now);
	if (t.weekday < 1 || t.weekday > 3) return null;
	const [y, m, d] = t.day.split('-').map(Number);
	const monday = new Date(Date.UTC(y, m - 1, d - (t.weekday - 1)));
	return monday.toISOString().slice(0, 10);
}

async function digestFor(
	db: D1Database,
	v: ChatViewer,
	now: Date,
	owner?: object
): Promise<ChatDraft[]> {
	void owner;
	const week = digestWeek(now);
	if (!week || !v.key) return [];
	const list = await listRooms(db, v, now);
	if (!list) return [];
	const [prefs, roomPrefs] = await Promise.all([chatPrefsOf(db, v.key), roomPrefsFor(db, v)]);
	const followed = (id: string, dm: boolean) => {
		const p: RoomPref | undefined = roomPrefs[id];
		return !dm && !muted(p?.muteUntil, now) && levelFor(prefs, p, false) !== 'nothing';
	};
	const rooms = list.rooms.filter((r) => r.kind !== 'ask' && followed(r.id, false));
	if (!rooms.length) return [];
	const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();
	const mutes = await mutedKeys(db, v);
	const { results } = await db
		.prepare(
			`SELECT room_id, author, pinned_at IS NOT NULL AS pinned FROM chat_messages
			 WHERE room_id IN (SELECT value FROM json_each(?1)) AND at >= ?2 AND author != ?3
			   AND reply_to IS NULL AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(JSON.stringify(rooms.map((r) => r.id)), since, v.key)
		.all<{ room_id: string; author: string; pinned: number }>();
	const counts = new Map<string, number>();
	let pins = 0;
	for (const r of results) {
		if (mutes.has(r.author)) continue;
		counts.set(r.room_id, (counts.get(r.room_id) ?? 0) + 1);
		pins += r.pinned ? 1 : 0;
	}
	const lines = rooms
		.filter((r) => counts.has(r.id))
		.sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
		.slice(0, 4)
		.map((r) => `${r.label} ${counts.get(r.id)}`);
	if (!lines.length) return [];
	const total = [...counts.values()].reduce((a, b) => a + b, 0);
	const first = rooms.find((r) => counts.has(r.id))!;
	return [
		{
			kind: 'chat-digest',
			key: `chat-digest:${week}`,
			at: `${week}T12:00:00.000Z`,
			title: 'Chat this week',
			detail: `${total} new in the rooms you follow: ${lines.join(', ')}${pins ? `. ${pins} pinned` : ''}.`,
			href: `/my/chat/r/${encodeURIComponent(first.id)}`
		}
	];
}

// ---------- the home card ----------

export interface ChatHome {
	mentions: number;
	replies: number;
	dms: number;
	/** The newest announcement in a room the person can open, read or not. */
	announcement: {
		who: string;
		words: string;
		place: string;
		at: string;
		href: string;
		unread: boolean;
	} | null;
	/** One place to open: the newest unread, else Chat. */
	href: string;
}

/** Counts and one announcement for the home Chat module. Null when there is nothing to say. */
export async function chatHomeFor(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<ChatHome | null> {
	try {
		// What landed for the person (never rejects) is read beside the room list, and the newest
		// announcement is asked for the moment the list is known, beside the landed messages' own read.
		const unreadP = chatUnread(db, v, now);
		const list = await listRooms(db, v, now);
		if (!list) return null;
		const ids = [...list.rooms.map((r) => r.id), ...(list.dms ?? []).map((d) => d.id)];
		const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();
		const aP = ids.length
			? db
					.prepare(
						`SELECT m.id, m.room_id, m.author, m.body, m.announced_at AS at,
						        m.id > COALESCE(r.last_id, 0) AS unread
						 FROM chat_messages m LEFT JOIN chat_reads r ON r.room_id = m.room_id AND r.person = ?1
						 WHERE m.room_id IN (SELECT value FROM json_each(?2)) AND m.announced_at >= ?3
						   AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
						 ORDER BY m.announced_at DESC LIMIT 1`
					)
					.bind(v.key, JSON.stringify(ids), since)
					.first<{
						id: number;
						room_id: string;
						author: string;
						body: string;
						at: string;
						unread: number;
					}>()
			: null;
		const [{ landed }, a] = await Promise.all([unreadP, aP]);
		const mentions = landed.filter((m) => m.reach === 'mention' && !m.dm).length;
		const replies = landed.filter((m) => m.reach === 'reply' && !m.dm).length;
		const dms = landed.filter((m) => m.dm).length;
		const room = a ? list.rooms.find((r) => r.id === a.room_id) : null;
		if (!mentions && !replies && !dms && !a) return null;
		return {
			mentions,
			replies,
			dms,
			announcement:
				a && room
					? {
							who: firstNameOf(a.author),
							words: words(a.body, 140),
							place: placeWords({ kind: room.kind, team: room.team }),
							at: a.at,
							href: roomHref(a.room_id, a.id),
							unread: !!a.unread
						}
					: null,
			href: landed[0] ? roomHref(landed[0].room, landed[0].id) : '/my/chat'
		};
	} catch (e) {
		console.error('chat home failed', e);
		return null;
	}
}

// ---------- announcements ----------

export const MAX_ANNOUNCEMENTS_PER_DAY = 5;

export type AnnounceOutcome =
	{ ok: true; roomId: string; rev: number; copied: boolean } | { ok: false; message: string };

export const ANNOUNCE_WORDS = {
	gone: 'That message is not there any more.',
	cannot: 'Only a leader of this room can mark an announcement.',
	here: 'A direct message or an ask cannot be an announcement.',
	limit: 'That is enough announcements for today. Try again tomorrow.',
	already: 'That one is already an announcement.'
} as const;

/**
 * A leader marks a message as an announcement. It goes into the `#announcements` room when one
 * exists (a copy by the same writer, posted as the leader), else it stays where it was written.
 * Readers of that room then get a For you item and the home card (levels and mutes still apply:
 * Nothing and a mute hold it). A leader of the room only (`pin`), capped per day.
 */
export async function announceMessage(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	opts: { adminEmails?: string } = {},
	now = new Date()
): Promise<AnnounceOutcome> {
	if (!Number.isSafeInteger(messageId) || messageId <= 0)
		return { ok: false, message: ANNOUNCE_WORDS.gone };
	const m = await db
		.prepare(
			`SELECT id, room_id, body, announced_at FROM chat_messages
			 WHERE id = ? AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(messageId)
		.first<{ id: number; room_id: string; body: string; announced_at: string | null }>();
	if (!m) return { ok: false, message: ANNOUNCE_WORDS.gone };
	const a = await accessForRoom(db, v, m.room_id, now);
	if (!a.ok) return { ok: false, message: ANNOUNCE_WORDS.gone };
	if (!a.pin) return { ok: false, message: ANNOUNCE_WORDS.cannot };
	if (a.kind === 'dm' || a.kind === 'ask' || a.kind === 'thread')
		return { ok: false, message: ANNOUNCE_WORDS.here };
	if (m.announced_at) return { ok: false, message: ANNOUNCE_WORDS.already };
	const dayStart = new Date(now.getTime() - 24 * 3_600_000).toISOString();
	const { n } = (await db
		.prepare(`SELECT COUNT(*) AS n FROM chat_messages WHERE announced_at >= ?`)
		.bind(dayStart)
		.first<{ n: number }>()) ?? { n: 0 };
	if (Number(n) >= MAX_ANNOUNCEMENTS_PER_DAY) return { ok: false, message: ANNOUNCE_WORDS.limit };
	let targetId = m.id;
	let roomId = m.room_id;
	let copied = false;
	const ann = await db
		.prepare(
			`SELECT id FROM chat_rooms WHERE kind = 'custom' AND archived_at IS NULL
			 AND lower(trim(title)) IN ('announcements', '#announcements') LIMIT 1`
		)
		.first<{ id: string }>();
	if (ann && ann.id !== m.room_id) {
		const aa = await accessForRoom(db, v, ann.id, now);
		if (aa.ok && aa.mayPost) {
			const r = await postMessage(db, v, aa, m.body, now, { adminEmails: opts.adminEmails });
			if (r.ok) {
				targetId = r.id;
				roomId = ann.id;
				copied = true;
			}
		}
	}
	const up = await db
		.prepare(`UPDATE chat_messages SET announced_at = ?1 WHERE id = ?2 AND announced_at IS NULL`)
		.bind(now.toISOString(), targetId)
		.run();
	if (!up.meta?.changes) return { ok: false, message: ANNOUNCE_WORDS.already };
	const rev = await db
		.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`)
		.bind(roomId)
		.first<{ rev: number }>();
	await audit(db, v.key, 'chat.announce', { message: targetId, room: roomId });
	return { ok: true, roomId, rev: rev?.rev ?? 0, copied };
}

// ---------- saved messages (a person's own) ----------

export const MAX_SAVED = 200;

export interface SavedItem {
	id: number;
	room: string;
	roomLabel: string;
	who: string;
	words: string;
	at: string;
	savedAt: string;
	href: string;
}

/** Ids this person has saved (for the "Saved" mark on a message's menu). */
export async function savedIds(db: D1Database, v: ChatViewer): Promise<number[]> {
	if (!v.key) return [];
	const { results } = await db
		.prepare(
			`SELECT message_id FROM chat_saved WHERE person = ? AND removed_at IS NULL
			 ORDER BY saved_at DESC LIMIT ?`
		)
		.bind(v.key, MAX_SAVED)
		.all<{ message_id: number }>();
	return results.map((r) => r.message_id);
}

export type SaveOutcome = { ok: true } | { ok: false; message: string };

/** Save a message to your own list. The room must open for you and the message must be shown. */
export async function saveMessage(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	now = new Date()
): Promise<SaveOutcome> {
	if (!v.key || !Number.isSafeInteger(messageId) || messageId <= 0)
		return { ok: false, message: 'That message is not there any more.' };
	const m = await db
		.prepare(
			`SELECT room_id FROM chat_messages WHERE id = ? AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(messageId)
		.first<{ room_id: string }>();
	if (!m || !(await accessForRoom(db, v, m.room_id, now)).ok)
		return { ok: false, message: 'That message is not there any more.' };
	const r = await db
		.prepare(
			`INSERT INTO chat_saved (person, message_id, saved_at)
			 SELECT ?1, ?2, ?3 WHERE (SELECT COUNT(*) FROM chat_saved WHERE person = ?1 AND removed_at IS NULL) < ?4
			   OR EXISTS (SELECT 1 FROM chat_saved WHERE person = ?1 AND message_id = ?2)
			 ON CONFLICT (person, message_id) DO UPDATE SET removed_at = NULL, saved_at = excluded.saved_at`
		)
		.bind(v.key, messageId, now.toISOString(), MAX_SAVED)
		.run();
	return r.meta?.changes
		? { ok: true }
		: { ok: false, message: 'Your saved list is full. Take a few off first.' };
}

/** Take a message off your saved list (the row stays, marked taken back). */
export async function unsaveMessage(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	now = new Date()
): Promise<boolean> {
	if (!v.key || !Number.isSafeInteger(messageId)) return false;
	const r = await db
		.prepare(
			`UPDATE chat_saved SET removed_at = ? WHERE person = ? AND message_id = ? AND removed_at IS NULL`
		)
		.bind(now.toISOString(), v.key, messageId)
		.run();
	return !!r.meta?.changes;
}

/** The person's saved messages, newest saved first, each room checked again by `accessForRoom`. */
export async function listSaved(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<SavedItem[]> {
	if (!v.key) return [];
	const { results } = await db
		.prepare(
			`SELECT s.message_id AS id, s.saved_at, m.room_id, m.author, m.body, m.at, m.reply_to,
			        m.taken_down_at, m.hidden_at
			 FROM chat_saved s JOIN chat_messages m ON m.id = s.message_id
			 WHERE s.person = ? AND s.removed_at IS NULL ORDER BY s.saved_at DESC LIMIT ?`
		)
		.bind(v.key, MAX_SAVED)
		.all<{
			id: number;
			saved_at: string;
			room_id: string;
			author: string;
			body: string;
			at: string;
			reply_to: number | null;
			taken_down_at: string | null;
			hidden_at: string | null;
		}>();
	const doors = new Map<string, Awaited<ReturnType<typeof accessForRoom>>>();
	const out: SavedItem[] = [];
	for (const r of results) {
		if (r.taken_down_at || r.hidden_at) continue;
		if (!doors.has(r.room_id)) doors.set(r.room_id, await accessForRoom(db, v, r.room_id, now));
		const a = doors.get(r.room_id)!;
		if (!a.ok) continue;
		out.push({
			id: r.id,
			room: r.room_id,
			roomLabel: a.kind === 'dm' ? 'A direct message' : a.title || a.kind,
			who: firstNameOf(r.author),
			words: words(r.body, 200),
			at: r.at,
			savedAt: r.saved_at,
			href: r.reply_to
				? `/my/chat/r/${encodeURIComponent(r.room_id)}?thread=${r.reply_to}#m${r.id}`
				: roomHref(r.room_id, r.id)
		});
	}
	return out;
}

// ---------- a custom status in the person's own words ----------

export { MAX_STATUS, STATUS_WORDS, cleanStatus };

/**
 * Save the viewer's own status ('' clears it): words, an optional emoji and a "clear after"
 * (a day unless another is picked). Still no links and no dates in the words.
 */
export async function setStatus(
	db: D1Database,
	v: ChatViewer,
	raw: unknown,
	now = new Date(),
	extra: { emoji?: unknown; clear?: unknown } = {}
): Promise<{ ok: true; status: string } | { ok: false; message: string }> {
	if (!v.key) return { ok: false, message: 'Sign in again to set a status.' };
	const c = cleanStatus(raw);
	if (!c.ok) return c;
	const emoji = cleanStatusEmoji(extra.emoji);
	const until = c.status || emoji ? statusUntil(extra.clear, now) : null;
	await db
		.prepare(
			`INSERT INTO chat_prefs (person, status, status_at, updated_at, status_emoji, status_until)
			 VALUES (?1, ?2, ?3, ?3, ?4, ?5)
			 ON CONFLICT (person) DO UPDATE SET status = ?2, status_at = ?3, status_emoji = ?4, status_until = ?5`
		)
		.bind(v.key, c.status, now.toISOString(), emoji, until)
		.run();
	return c;
}

/** The viewer's own status, emoji and when it clears, for the editor. Cleared ones read as empty. */
export async function myStatus(
	db: D1Database,
	key: string,
	now = new Date()
): Promise<{ text: string; emoji: string; until: string | null }> {
	const r = await db
		.prepare(`SELECT status, status_emoji, status_until FROM chat_prefs WHERE person = ?`)
		.bind(key)
		.first<{ status: string; status_emoji: string; status_until: string | null }>();
	if (!r || !statusLive(r.status_until, now)) return { text: '', emoji: '', until: null };
	return { text: r.status, emoji: r.status_emoji, until: r.status_until };
}

// ---------- pause notifications and Do not disturb ----------

/** Pause every chat notice for a while ('off' ends it). Their own choice, never shown to anyone. */
export async function setPause(
	db: D1Database,
	v: ChatViewer,
	choice: unknown,
	now = new Date()
): Promise<string | null | undefined> {
	if (!v.key) return undefined;
	const until = pauseUntil(choice, now);
	if (until === undefined) return undefined;
	await db
		.prepare(
			`INSERT INTO chat_prefs (person, paused_until, updated_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (person) DO UPDATE SET paused_until = ?2`
		)
		.bind(v.key, until, now.toISOString())
		.run();
	return until;
}

/** Do not disturb: a presence choice that holds every notice back, like a pause with no end. */
export async function setDnd(db: D1Database, v: ChatViewer, on: boolean): Promise<boolean> {
	if (!v.key) return false;
	await db
		.prepare(
			`INSERT INTO chat_presence (person, dnd) VALUES (?, ?)
			 ON CONFLICT (person) DO UPDATE SET dnd = excluded.dnd`
		)
		.bind(v.key, on ? 1 : 0)
		.run();
	return true;
}

/** The person's own quiet state (a running pause, Do not disturb), for their own panel. */
export async function quietOf(
	db: D1Database,
	key: string,
	now = new Date()
): Promise<{ pausedUntil: string | null; dnd: boolean }> {
	const [p, d] = await Promise.all([
		db
			.prepare(`SELECT paused_until FROM chat_prefs WHERE person = ?`)
			.bind(key)
			.first<{ paused_until: string | null }>(),
		db.prepare(`SELECT dnd FROM chat_presence WHERE person = ?`).bind(key).first<{ dnd: number }>()
	]);
	return {
		pausedUntil: paused(p?.paused_until, now) ? p!.paused_until : null,
		dnd: !!d?.dnd
	};
}

/** Does anything reach this person right now? False while paused or in Do not disturb. */
export async function isQuiet(db: D1Database, key: string, now = new Date()): Promise<boolean> {
	const q = await quietOf(db, key, now);
	return !!q.pausedUntil || q.dnd;
}

/** Statuses by person key, for the people a page is about to draw (only ones that have one). */
export async function statusesFor(
	db: D1Database,
	keys: readonly string[],
	now = new Date()
): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	if (!keys.length) return out;
	const { results } = await db
		.prepare(
			`SELECT person, status, status_emoji, status_until FROM chat_prefs
			 WHERE (status != '' OR status_emoji != '') AND person IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(keys))
		.all<{ person: string; status: string; status_emoji: string; status_until: string | null }>();
	for (const r of results)
		if (statusLive(r.status_until, now)) out.set(r.person, `${r.status_emoji} ${r.status}`.trim());
	return out;
}

// ---------- mute a person for yourself ----------

/**
 * Mute or unmute one person for the viewer only. Their messages fold shut and never notify you;
 * leaders still read everything and reports are unchanged. Not yourself.
 */
export async function setPersonMuted(
	db: D1Database,
	v: ChatViewer,
	who: string | null,
	on: boolean,
	now = new Date()
): Promise<boolean> {
	if (!v.key || !who || who === v.key) return false;
	if (on)
		await db
			.prepare(
				`INSERT INTO chat_person_mutes (person, muted, at) VALUES (?1, ?2, ?3)
				 ON CONFLICT (person, muted) DO UPDATE SET removed_at = NULL, at = excluded.at`
			)
			.bind(v.key, who, now.toISOString())
			.run();
	else
		await db
			.prepare(
				`UPDATE chat_person_mutes SET removed_at = ? WHERE person = ? AND muted = ? AND removed_at IS NULL`
			)
			.bind(now.toISOString(), v.key, who)
			.run();
	return true;
}

// ---------- reports for leaders' For you ----------

/** A leader can mute no one's reports away: this only reads (the decision stays on /admin/chat). */
export const mayDecideReports = (v: ChatViewer) => can(v.roles, 'chat.moderate');

// ---------- push: what may buzz a phone ----------

export const PUSH_ROOM_GAP_MS = 5 * 60_000;
const CHAT_KIND = /^chat-/;
const roomOfKey = (key: string): string | null => key.split('|')[1] ?? null;

/**
 * Narrow the pushable chat items: during a live run only a mention in that Sunday's crew room may
 * buzz; and one push per room per few minutes (the rest wait for the next run, still unread).
 * Pure over the rows it reads; the other kinds pass through untouched.
 */
export function narrowChatPush<T extends { kind: string; key: string }>(
	items: readonly T[],
	opts: { live: boolean; recentRooms: ReadonlySet<string> }
): T[] {
	return items.filter((i) => {
		if (!CHAT_KIND.test(i.kind)) return true;
		const room = roomOfKey(i.key);
		if (opts.live && !(i.kind === 'chat-mention' && room?.startsWith('sunday:'))) return false;
		if (room && opts.recentRooms.has(room)) return false;
		return true;
	});
}

/** Rooms already pushed to this person in the last few minutes (from the claimed keys). */
export async function recentPushedRooms(
	db: D1Database,
	person: string,
	now: Date
): Promise<Set<string>> {
	const since = new Date(now.getTime() - PUSH_ROOM_GAP_MS).toISOString();
	const { results } = await db
		.prepare(
			`SELECT item FROM push_items WHERE person = ? AND sent = 1 AND at >= ? AND item LIKE 'chat-%'`
		)
		.bind(person, since)
		.all<{ item: string }>();
	const rooms = new Set<string>();
	for (const r of results) {
		const room = roomOfKey(r.item);
		if (room) rooms.add(room);
	}
	return rooms;
}
