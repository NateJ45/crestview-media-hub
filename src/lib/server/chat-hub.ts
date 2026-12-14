// Chat build C on the server (docs/CHAT-NEXT-PLAN.md sections 2, 2b, 2c, 4 and 7; README "Team chat"):
// hub lines, the Hub bot's commands, and the Slack-style tools. With server/chat.ts and
// server/chat-notify.ts it is one of the three files that touch the chat tables (chat.spec.ts names
// them). Every room it opens, it opens through `accessForRoom`; the person is always the viewer
// built from `locals`, never a form field.
//
// Rules it keeps (docs/FEATURE-RULES.md "Team chat"):
//  - `postHubLine` posts once per thing (a guarded insert keyed on the thing's id and version,
//    `chat_hub_lines`), as the author `hub`, and never pushes: chat-notify leaves hub lines out of
//    For you and phones. It runs only from the place that does the work (an import, the pull, a
//    publish action), never a page GET. Each kind can be switched off by a leader.
//  - A line never names a person who did not choose to be named: callers pass first names only
//    where the person acted in a shared place (a shoot claim), and never contacts, away dates or
//    under-18 details.
//  - Commands re-check the capability of the flow they open and answer only the asker, except
//    /poll, which posts.
//  - Webhook tokens are shown once and kept as a salted hash; a token is checked before any D1
//    write. Nothing is deleted: hooks are revoked, workflows archived, sends cancelled.
import { serviceName, jobName } from '#lib/catalog.js';
import { can } from '#lib/capabilities.js';
import { remindAt } from '#lib/chat-quiet.js';
import {
	COMMANDS,
	FORUM_TAGS,
	HOOK_PER_HOUR,
	HUB_AUTHOR,
	JOB_ROOMS,
	MAX_BOOKMARKS,
	MAX_HOOKS_PER_ROOM,
	MAX_SCHEDULED,
	MAX_WORKFLOWS,
	SCHEDULE_MAX_MS,
	SLOW_STEPS,
	cleanBookmark,
	cleanCanvas,
	cleanLine,
	cleanPath,
	cleanWorkflow,
	groupJob,
	groupMentions,
	handoffBody,
	hubDef,
	isHookId,
	isHookToken,
	isLineKind,
	isPrivateHubRoom,
	jobDef,
	lineKey,
	pairUp,
	parseCommand,
	parsePoll,
	parseRemind,
	weeklyDue,
	workflowWords,
	type ChatFilters,
	type LineKind,
	type RoomRules,
	type WorkflowInput
} from '#lib/chat-hub.js';
import {
	FORWARD_MAX,
	MAX_BODY,
	LEADERS_ROOM,
	leadersRoomTeam,
	cleanBody,
	chatTeamsOf,
	firstNameOf,
	isRoomId,
	roomLabel,
	snippetOf
} from '#lib/chat.js';
import { crewRoomId, serviceJobs } from '#lib/chat-crew.js';
import { chatHubOn } from '#lib/hub-settings.js';
import { NOT_NEEDED, CREATIVE_SLOT_KEYS, type SlotKey } from '#lib/rota-types.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { JOBS, type ServiceName } from '#lib/team.js';
import type { HubEvent } from '#lib/hub-events.js';
import {
	accessForRoom,
	listRooms,
	notifyChat,
	openDm,
	postMessage,
	setRoomPref,
	type ChatViewer,
	type OkAccess
} from './chat.js';
import { crewRoomsNow } from './chat-crew.js';
import { peopleInJob } from './chat-made.js';
import { audit, todayIso } from './db.js';
import { getHubSettings } from './hub-settings.js';
import { markHubEventsTaken, takeHubEvents } from './hub-events.js';
import { isMinorNow } from './minors.js';
import { accessByEmail } from './sign-in-access.js';

type Env = { REALTIME?: Fetcher; NOTIFY_SECRET?: string; ADMIN_EMAILS?: string };

const hex = (n: number) =>
	[...crypto.getRandomValues(new Uint8Array(n))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');

async function sha256(s: string): Promise<string> {
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
	return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- line kinds ----------

/** The line kinds a leader switched off. */
export async function linesOff(db: D1Database): Promise<Set<string>> {
	const { results } = await db
		.prepare(`SELECT kind FROM chat_line_kinds WHERE off = 1`)
		.all<{ kind: string }>()
		.catch(() => ({ results: [] as { kind: string }[] }));
	return new Set(results.map((r) => r.kind));
}

/** Switch one kind of line on or off (chat.oversee). Audited by kind. */
export async function setLineKind(
	db: D1Database,
	v: ChatViewer,
	kind: unknown,
	on: boolean,
	now = new Date()
): Promise<boolean> {
	if (!can(v.roles, 'chat.oversee') || !isLineKind(kind)) return false;
	await db
		.prepare(
			`INSERT INTO chat_line_kinds (kind, off, by, at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (kind) DO UPDATE SET off = ?2, by = ?3, at = ?4`
		)
		.bind(kind, on ? 0 : 1, v.key, now.toISOString())
		.run();
	await audit(db, v.key, 'chatLineKind', { kind, on });
	return true;
}

// ---------- posting a hub line ----------

export interface HubLine {
	kind: LineKind;
	/** The thing's id and version (`lineKey`): the same key is never posted twice to one room. */
	key: string;
	/** One room or several (each gets the line once). */
	room: string | readonly string[];
	text: string;
	/** A hub path to open, drawn beside the line. */
	href?: string;
}

/** The chat_rooms row a made room or a crew room needs before its first message. */
function roomRow(roomId: string): {
	kind: string;
	title: string;
	team: string | null;
	subjectKind: string | null;
	subjectId: string | null;
} | null {
	if (roomId.startsWith('hub:'))
		return hubDef(roomId)
			? {
					kind: 'hub',
					title: hubDef(roomId)!.label,
					team: null,
					subjectKind: null,
					subjectId: null
				}
			: null;
	if (roomId.startsWith('job:'))
		return jobDef(roomId)
			? {
					kind: 'job',
					title: jobDef(roomId)!.label,
					team: null,
					subjectKind: null,
					subjectId: null
				}
			: null;
	if (roomId.startsWith('first:'))
		return { kind: 'first', title: 'first-sunday', team: null, subjectKind: null, subjectId: null };
	if (roomId.startsWith('sunday:'))
		return { kind: 'sunday', title: '', team: null, subjectKind: null, subjectId: null };
	if (leadersRoomTeam(roomId))
		return { kind: 'leaders', title: 'Leaders', team: null, subjectKind: null, subjectId: null };
	if (roomId.startsWith('team:'))
		return { kind: 'team', title: '', team: roomId.slice(5), subjectKind: null, subjectId: null };
	// A made room (`room:<id>`) already exists; its row is only here so a pin or rename line can land.
	if (roomId.startsWith('room:'))
		return { kind: 'custom', title: '', team: null, subjectKind: null, subjectId: null };
	if (roomId.startsWith('thread:')) {
		const [, k, id] = roomId.split(':');
		return { kind: 'thread', title: `${k}:${id}`, team: null, subjectKind: k, subjectId: id };
	}
	return null;
}

/**
 * Post one calm line, as the hub, once per thing per room. Returns how many rooms got it. Never
 * throws; off (teamChat or chatHubRooms off, or the kind switched off) posts nothing.
 */
export async function postHubLine(
	db: D1Database,
	line: HubLine,
	opts: { env?: Env; now?: Date; settingsOn?: boolean } = {}
): Promise<number> {
	try {
		const on = opts.settingsOn ?? chatHubOn(await getHubSettings(db));
		if (!on) return 0;
		if (!isLineKind(line.kind) || (await linesOff(db)).has(line.kind)) return 0;
		const text = cleanLine(line.text);
		if (!text || !line.key) return 0;
		const href = cleanPath(line.href);
		const now = opts.now ?? new Date();
		const at = now.toISOString();
		let posted = 0;
		const rooms = [...new Set(typeof line.room === 'string' ? [line.room] : line.room)];
		for (const roomId of rooms.slice(0, 12)) {
			const row = isRoomId(roomId) ? roomRow(roomId) : null;
			if (!row) continue;
			const key = `${line.key}@${roomId}`.slice(0, 240);
			const claim = await db
				.prepare(
					`INSERT OR IGNORE INTO chat_hub_lines (key, kind, room_id, href, at) VALUES (?, ?, ?, ?, ?)`
				)
				.bind(key, line.kind, roomId, href, at)
				.run();
			if (!claim.meta?.changes) continue;
			const [, msg] = await db.batch([
				db
					.prepare(
						`INSERT OR IGNORE INTO chat_rooms (id, kind, subject_kind, subject_id, title, team, created_by, created_at)
						 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
					)
					.bind(
						roomId,
						row.kind,
						row.subjectKind,
						row.subjectId,
						row.title,
						row.team,
						HUB_AUTHOR,
						at
					),
				db
					.prepare(
						`INSERT INTO chat_messages (room_id, author, body, at)
						 SELECT ?1, ?2, ?3, ?4 WHERE (SELECT archived_at FROM chat_rooms WHERE id = ?1) IS NULL`
					)
					.bind(roomId, HUB_AUTHOR, text, at)
			]);
			if (!msg.meta?.changes) continue;
			const id = Number(msg.meta.last_row_id);
			const room = await db.batch([
				db.prepare(`UPDATE chat_hub_lines SET message_id = ? WHERE key = ?`).bind(id, key),
				db.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`).bind(roomId)
			]);
			const rev = (room[1].results?.[0] as { rev?: number } | undefined)?.rev ?? 0;
			if (opts.env) await notifyChat(opts.env, roomId, rev);
			posted++;
		}
		// Workflows that start from this kind of line (never from a workflow's own line).
		if (posted && line.kind !== 'workflow') await runLineWorkflows(db, line.kind, line.key, opts);
		return posted;
	} catch (e) {
		console.error('hub line failed', (e as Error)?.name);
		return 0;
	}
}

/** The crew rooms for one Sunday's services, by date (both services unless one is named). */
export function crewRoomsOn(date: string, service?: ServiceName): string[] {
	const list: ServiceName[] = service ? [service] : ['Traditional', 'Contemporary'];
	return list.map((s) => crewRoomId(date, s));
}

// ---------- welcome card ----------

export async function welcomeSeen(db: D1Database, v: ChatViewer, roomId: string): Promise<boolean> {
	const r = await db
		.prepare(`SELECT 1 AS x FROM chat_welcome_seen WHERE room_id = ? AND person = ?`)
		.bind(roomId, v.key)
		.first<{ x: number }>()
		.catch(() => null);
	return !!r;
}

export async function markWelcome(db: D1Database, v: ChatViewer, a: OkAccess, now = new Date()) {
	await db
		.prepare(`INSERT OR IGNORE INTO chat_welcome_seen (room_id, person, at) VALUES (?, ?, ?)`)
		.bind(a.roomId, v.key, now.toISOString())
		.run();
}

// ---------- help-desk (forum) ----------

type Change = { ok: true; roomId: string; rev: number } | { ok: false; message: string };

async function bump(db: D1Database, roomId: string): Promise<number> {
	const r = await db
		.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`)
		.bind(roomId)
		.first<{ rev: number }>();
	return r?.rev ?? 0;
}

/** A root question in a forum room, and whether this viewer may tag or mark it. */
async function forumRoot(db: D1Database, v: ChatViewer, a: OkAccess, id: number) {
	if (!a.made?.forum || !Number.isSafeInteger(id)) return null;
	const m = await db
		.prepare(
			`SELECT author FROM chat_messages WHERE id = ? AND room_id = ? AND reply_to IS NULL
			   AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(id, a.roomId)
		.first<{ author: string }>();
	if (!m || m.author === HUB_AUTHOR) return null;
	return m.author === v.key || a.oversee || a.moderate ? m : null;
}

export async function setForumTag(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	id: number,
	tag: unknown
): Promise<Change> {
	if (typeof tag !== 'string' || (tag !== '' && !FORUM_TAGS.includes(tag)))
		return { ok: false, message: 'Pick one of the tags.' };
	if (!(await forumRoot(db, v, a, id))) return { ok: false, message: 'That is not available now.' };
	await db
		.prepare(
			`INSERT INTO chat_forum (message_id, tag) VALUES (?1, ?2)
			 ON CONFLICT (message_id) DO UPDATE SET tag = ?2`
		)
		.bind(id, tag)
		.run();
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

export async function setAnswered(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	id: number,
	on: boolean,
	now = new Date()
): Promise<Change> {
	if (!(await forumRoot(db, v, a, id))) return { ok: false, message: 'That is not available now.' };
	await db
		.prepare(
			`INSERT INTO chat_forum (message_id, answered_at, answered_by) VALUES (?1, ?2, ?3)
			 ON CONFLICT (message_id) DO UPDATE SET answered_at = ?2, answered_by = ?3`
		)
		.bind(id, on ? now.toISOString() : null, on ? v.key : null)
		.run();
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

// ---------- room rules ----------

/** Slow mode, leaders-only posting, freeze: whoever may manage the room (`pin`). Audited. */
export async function setRules(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	raw: { slow?: unknown; leadersOnly?: unknown; frozen?: unknown },
	now = new Date()
): Promise<Change> {
	if (!a.pin || a.kind === 'dm' || a.kind === 'ask')
		return { ok: false, message: 'Only the people who look after this room can change that.' };
	const slow = Number(raw.slow ?? a.rules?.slow ?? 0);
	if (!(SLOW_STEPS as readonly number[]).includes(slow))
		return { ok: false, message: 'Pick one of the slow mode steps.' };
	const r: RoomRules = {
		slow,
		leadersOnly: raw.leadersOnly === undefined ? !!a.rules?.leadersOnly : raw.leadersOnly === true,
		frozen: raw.frozen === undefined ? !!a.rules?.frozen : raw.frozen === true
	};
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO chat_room_rules (room_id, slow, leaders_only, frozen_at, by, at)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
			 ON CONFLICT (room_id) DO UPDATE SET slow = ?2, leaders_only = ?3,
			   frozen_at = CASE WHEN ?4 IS NULL THEN NULL ELSE COALESCE(frozen_at, ?4) END, by = ?5, at = ?6`
		)
		.bind(a.roomId, r.slow, r.leadersOnly ? 1 : 0, r.frozen ? at : null, v.key, at)
		.run();
	await audit(db, v.key, 'chatRoomRules', { room: a.roomId, ...r });
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

// ---------- bookmarks ----------

export interface Bookmark {
	id: string;
	label: string;
	href: string;
}

export async function listBookmarks(db: D1Database, roomId: string): Promise<Bookmark[]> {
	const { results } = await db
		.prepare(
			`SELECT id, label, href FROM chat_bookmarks WHERE room_id = ? AND archived_at IS NULL
			 ORDER BY sort, at LIMIT ?`
		)
		.bind(roomId, MAX_BOOKMARKS)
		.all<Bookmark>()
		.catch(() => ({ results: [] as Bookmark[] }));
	return results;
}

export async function addBookmark(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	label: unknown,
	href: unknown,
	now = new Date()
): Promise<Change> {
	if (!a.pin) return { ok: false, message: 'Only the people who look after this room add links.' };
	const c = cleanBookmark(label, href);
	if (!c.ok) return c;
	if ((await listBookmarks(db, a.roomId)).length >= MAX_BOOKMARKS)
		return { ok: false, message: `A room holds ${MAX_BOOKMARKS} links. Take one away first.` };
	const sort = (await listBookmarks(db, a.roomId)).length;
	const id = `b_${hex(8)}`;
	await db
		.prepare(
			`INSERT INTO chat_bookmarks (id, room_id, label, href, sort, by, at) VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, a.roomId, c.label, c.href, sort, v.key, now.toISOString())
		.run();
	await audit(db, v.key, 'chatBookmark', { room: a.roomId, id });
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

export async function removeBookmark(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	id: unknown,
	now = new Date()
): Promise<Change> {
	if (!a.pin || typeof id !== 'string') return { ok: false, message: 'That is not available now.' };
	await db
		.prepare(
			`UPDATE chat_bookmarks SET archived_at = ? WHERE id = ? AND room_id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), id, a.roomId)
		.run();
	await audit(db, v.key, 'chatBookmarkOff', { room: a.roomId, id });
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

/** Move a link one place earlier or later. */
export async function moveBookmark(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	id: unknown,
	dir: number
): Promise<Change> {
	if (!a.pin) return { ok: false, message: 'That is not available now.' };
	const list = await listBookmarks(db, a.roomId);
	const i = list.findIndex((b) => b.id === id);
	const j = i + (dir < 0 ? -1 : 1);
	if (i < 0 || j < 0 || j >= list.length)
		return { ok: false, message: 'That link is already there.' };
	[list[i], list[j]] = [list[j], list[i]];
	await db.batch(
		list.map((b, n) => db.prepare(`UPDATE chat_bookmarks SET sort = ? WHERE id = ?`).bind(n, b.id))
	);
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

// ---------- canvas ----------

export interface CanvasView {
	title: string;
	body: string;
	/** The version this copy is; a save sends it back, and a stale one is refused. */
	rev: number;
	updatedAt: string;
	/** First name only. */
	by: string;
}

/** A room's pinned canvas, or null (none, or archived). The caller has opened the room already. */
export async function getCanvas(db: D1Database, roomId: string): Promise<CanvasView | null> {
	const r = await db
		.prepare(
			`SELECT title, body, rev, updated_by, updated_at FROM chat_canvases
			 WHERE room_id = ? AND archived_at IS NULL`
		)
		.bind(roomId)
		.first<{ title: string; body: string; rev: number; updated_by: string; updated_at: string }>()
		.catch(() => null);
	return r
		? {
				title: r.title,
				body: r.body,
				rev: r.rev,
				updatedAt: r.updated_at,
				by: r.updated_by === HUB_AUTHOR ? 'Hub' : firstNameOf(r.updated_by)
			}
		: null;
}

/**
 * Save the room's canvas (`chat.moderate`, which is `a.moderate`): a title and Markdown. `rev` is the
 * version the person was looking at (0 for a first canvas), so a stale page is refused instead of
 * overwriting. Every saved version is kept (`chat_canvas_revisions`); the audit row holds ids only.
 * Nothing is deleted.
 */
export async function saveCanvas(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	input: { title: unknown; body: unknown; rev: unknown },
	now = new Date()
): Promise<Change> {
	if (!a.moderate || a.kind === 'dm' || a.kind === 'ask' || a.kind === 'first')
		return { ok: false, message: 'Only the people who look after this room write its canvas.' };
	const c = cleanCanvas(input.title, input.body);
	if (!c.ok) return c;
	const expected = Number(input.rev);
	if (!Number.isSafeInteger(expected) || expected < 0)
		return { ok: false, message: 'That is not available now.' };
	const at = now.toISOString();
	const row = await db
		.prepare(`SELECT rev, archived_at FROM chat_canvases WHERE room_id = ?`)
		.bind(a.roomId)
		.first<{ rev: number; archived_at: string | null }>();
	// An archived canvas reads as none: the page sent 0 for it.
	const current = row && !row.archived_at ? row.rev : 0;
	if (expected !== current)
		return {
			ok: false,
			message: 'Someone changed the canvas while you were writing. Open it again.'
		};
	const next = (row?.rev ?? 0) + 1;
	const done = row
		? await db
				.prepare(
					`UPDATE chat_canvases SET title = ?3, body = ?4, rev = rev + 1, updated_by = ?5, updated_at = ?6,
					 archived_at = NULL, archived_by = NULL WHERE room_id = ?1 AND rev = ?2`
				)
				.bind(a.roomId, row.rev, c.title, c.body, v.key, at)
				.run()
		: await db
				.prepare(
					`INSERT OR IGNORE INTO chat_canvases (room_id, title, body, rev, updated_by, updated_at)
					 VALUES (?1, ?2, ?3, 1, ?4, ?5)`
				)
				.bind(a.roomId, c.title, c.body, v.key, at)
				.run();
	if (!done.meta?.changes)
		return {
			ok: false,
			message: 'Someone changed the canvas while you were writing. Open it again.'
		};
	await db
		.prepare(
			`INSERT INTO chat_canvas_revisions (room_id, rev, title, body, by, at) VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(a.roomId, next, c.title, c.body, v.key, at)
		.run();
	await audit(db, v.key, 'chatCanvas', { room: a.roomId, rev: next });
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

/** Take the canvas down. The row and every revision stay; a later save brings it back as a new version. */
export async function archiveCanvas(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	now = new Date()
): Promise<Change> {
	if (!a.moderate) return { ok: false, message: 'That is not available now.' };
	const r = await db
		.prepare(
			`UPDATE chat_canvases SET archived_at = ?, archived_by = ? WHERE room_id = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), v.key, a.roomId)
		.run();
	if (!r.meta?.changes) return { ok: false, message: 'There is no canvas to take down.' };
	await audit(db, v.key, 'chatCanvasOff', { room: a.roomId });
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

// ---------- edit, forward ----------

/** Edit your own words. The words before are kept for chat.oversee (`chat_edits`). */
export async function editMessage(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	id: number,
	raw: unknown,
	now = new Date()
): Promise<Change> {
	if (!a.mayPost || !Number.isSafeInteger(id))
		return { ok: false, message: 'That is not available now.' };
	const c = cleanBody(raw);
	if (!c.ok)
		return {
			ok: false,
			message: c.problem === 'empty' ? 'Write something first.' : 'That is a bit long.'
		};
	const m = await db
		.prepare(
			`SELECT body FROM chat_messages WHERE id = ? AND room_id = ? AND author = ?
			   AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(id, a.roomId, v.key)
		.first<{ body: string }>();
	if (!m || v.key === HUB_AUTHOR)
		return { ok: false, message: 'You can edit only your own messages.' };
	if (m.body === c.body) return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
	const at = now.toISOString();
	await db.batch([
		db
			.prepare(`INSERT INTO chat_edits (message_id, old_body, at) VALUES (?, ?, ?)`)
			.bind(id, m.body, at),
		db.prepare(`UPDATE chat_messages SET body = ?, edited_at = ? WHERE id = ?`).bind(c.body, at, id)
	]);
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

/** The words before each edit, oldest first: chat.oversee only. */
export async function editHistory(
	db: D1Database,
	a: OkAccess,
	id: number
): Promise<{ body: string; at: string }[] | null> {
	if (!a.oversee || !Number.isSafeInteger(id)) return null;
	const { results } = await db
		.prepare(
			`SELECT e.old_body AS body, e.at FROM chat_edits e JOIN chat_messages m ON m.id = e.message_id
			 WHERE e.message_id = ? AND m.room_id = ? ORDER BY e.at`
		)
		.bind(id, a.roomId)
		.all<{ body: string; at: string }>();
	return results;
}

/**
 * The words a message shortcut ("Make a to-do", "Report a fault", "Start a guide draft", "Add to
 * the shoot board") puts in the target form. Only the message's id travels in the link; the words
 * are read here, through the room's own door, from a shown message in a room whose words may
 * travel (never a direct message, ask, Leaders, First Sunday or prayer room), one clean line of
 * at most 280 characters. Anything else is empty, so the form just opens blank.
 */
export async function messageWords(
	db: D1Database,
	v: ChatViewer,
	id: unknown,
	now = new Date()
): Promise<string> {
	const n = Number(id);
	if (!Number.isSafeInteger(n) || n <= 0) return '';
	const m = await db
		.prepare(
			`SELECT room_id, body FROM chat_messages WHERE id = ? AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(n)
		.first<{ room_id: string; body: string }>()
		.catch(() => null);
	if (!m?.body || !isRoomId(m.room_id)) return '';
	const a = await accessForRoom(db, v, m.room_id, now);
	if (!a.ok || staysPut(a)) return '';
	return cleanLine(snippetOf(m.body, 280));
}

/** Rooms whose words never travel: direct messages, asks, Leaders, First Sundays, prayer. */
const staysPut = (a: OkAccess) =>
	['dm', 'ask', 'leaders', 'first'].includes(a.kind) || isPrivateHubRoom(a.roomId);

/**
 * Forward a shown message to up to FORWARD_MAX other rooms this person may post in, with an
 * optional note. Each copy is a snapshot (the words, who wrote them, where and when, and the note,
 * in `fwd`): a later edit of the original never changes it. The source and every target are each
 * opened by their own door; private rooms never forward out. Rooms that refuse are counted, not named.
 */
export async function forwardMessages(
	db: D1Database,
	v: ChatViewer,
	from: OkAccess,
	id: number,
	toRooms: unknown,
	note: unknown,
	adminEmails: string | undefined,
	now = new Date()
): Promise<
	| { ok: true; sent: { roomId: string; rev: number }[]; refused: number }
	| { ok: false; message: string }
> {
	if (staysPut(from)) return { ok: false, message: 'Messages in this room stay here.' };
	const wanted = [...new Set(Array.isArray(toRooms) ? toRooms : [toRooms])].filter(
		(r): r is string => isRoomId(r) && r !== from.roomId
	);
	if (!wanted.length) return { ok: false, message: 'Pick another room.' };
	if (wanted.length > FORWARD_MAX)
		return { ok: false, message: `Forward to ${FORWARD_MAX} rooms at most.` };
	const m = await db
		.prepare(
			`SELECT id, author, body, at, reply_to FROM chat_messages WHERE id = ? AND room_id = ?
			   AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(id, from.roomId)
		.first<{ id: number; author: string; body: string; at: string; reply_to: number | null }>();
	if (!m || !m.body) return { ok: false, message: 'That is not available now.' };
	const who = m.author === HUB_AUTHOR ? 'Hub' : firstNameOf(m.author);
	const extra = typeof note === 'string' ? note.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
	const fwd = JSON.stringify({
		who,
		room: roomLabel(from).slice(0, 60),
		at: m.at,
		...(extra ? { note: extra } : {})
	});
	const sent: { roomId: string; rev: number }[] = [];
	let refused = 0;
	for (const toRoom of wanted) {
		const to = await accessForRoom(db, v, toRoom, now);
		if (!to.ok || !to.mayPost || staysPutInto(to)) {
			refused++;
			continue;
		}
		const r = await postMessage(db, v, to, snippetOf(m.body, MAX_BODY), now, { adminEmails });
		if (!r.ok) {
			refused++;
			continue;
		}
		await db
			.prepare(`UPDATE chat_messages SET fwd = ? WHERE id = ? AND author = ?`)
			.bind(fwd, r.id, v.key)
			.run();
		sent.push({ roomId: to.roomId, rev: r.rev });
	}
	if (!sent.length) return { ok: false, message: 'That could not be sent. Try again in a minute.' };
	return { ok: true, sent, refused };
}

/** Ask rooms, First Sundays and private hub rooms (prayer) never receive a forward. */
const staysPutInto = (a: OkAccess) =>
	['ask', 'first'].includes(a.kind) || isPrivateHubRoom(a.roomId);

/** The older single-room form, kept for callers and specs: one room, the first result. */
export async function forwardMessage(
	db: D1Database,
	v: ChatViewer,
	from: OkAccess,
	id: number,
	toRoom: unknown,
	note: unknown,
	adminEmails: string | undefined,
	now = new Date()
): Promise<Change> {
	const r = await forwardMessages(db, v, from, id, [toRoom], note, adminEmails, now);
	if (!r.ok) return r;
	return { ok: true, roomId: r.sent[0].roomId, rev: r.sent[0].rev };
}

// ---------- scheduled send ----------

export interface ScheduledItem {
	id: string;
	room: string;
	body: string;
	sendAt: string;
}

export async function scheduleMessage(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	raw: unknown,
	sendAt: unknown,
	now = new Date()
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
	if (!a.oversee || !a.mayPost) return { ok: false, message: 'Scheduled send is for leaders.' };
	const c = cleanBody(raw);
	if (!c.ok) return { ok: false, message: 'Write something first.' };
	const t = typeof sendAt === 'string' ? Date.parse(sendAt) : NaN;
	if (!Number.isFinite(t) || t <= now.getTime() + 60_000 || t > now.getTime() + SCHEDULE_MAX_MS)
		return { ok: false, message: 'Pick a time from a few minutes from now, up to 60 days ahead.' };
	const n = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM chat_scheduled WHERE author = ? AND sent_at IS NULL AND cancelled_at IS NULL`
		)
		.bind(v.key)
		.first<{ n: number }>();
	if ((n?.n ?? 0) >= MAX_SCHEDULED)
		return { ok: false, message: `You have ${MAX_SCHEDULED} waiting. Send or cancel one first.` };
	const id = `s_${hex(8)}`;
	await db
		.prepare(
			`INSERT INTO chat_scheduled (id, room_id, author, body, send_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(id, a.roomId, v.key, c.body, new Date(t).toISOString(), now.toISOString())
		.run();
	await audit(db, v.key, 'chatSchedule', { room: a.roomId, id });
	return { ok: true, id };
}

export async function myScheduled(
	db: D1Database,
	v: ChatViewer,
	roomId: string
): Promise<ScheduledItem[]> {
	const { results } = await db
		.prepare(
			`SELECT id, room_id AS room, body, send_at AS sendAt FROM chat_scheduled
			 WHERE author = ? AND room_id = ? AND sent_at IS NULL AND cancelled_at IS NULL ORDER BY send_at`
		)
		.bind(v.key, roomId)
		.all<ScheduledItem>()
		.catch(() => ({ results: [] as ScheduledItem[] }));
	return results;
}

export async function cancelScheduled(
	db: D1Database,
	v: ChatViewer,
	id: unknown,
	now = new Date()
) {
	if (typeof id !== 'string') return false;
	const r = await db
		.prepare(
			`UPDATE chat_scheduled SET cancelled_at = ? WHERE id = ? AND author = ? AND sent_at IS NULL AND cancelled_at IS NULL`
		)
		.bind(now.toISOString(), id, v.key)
		.run();
	return !!r.meta?.changes;
}

/** The viewer for a stored author (a Roster name), from their own sign-in access now. */
async function viewerFor(
	db: D1Database,
	key: string,
	adminEmails: string | undefined
): Promise<ChatViewer | null> {
	const p = await db
		.prepare(`SELECT email FROM people WHERE rota = ? AND email != '' LIMIT 1`)
		.bind(key)
		.first<{ email: string }>()
		.catch(() => null);
	if (!p) return null;
	const acc = await accessByEmail(db, p.email, adminEmails);
	return acc ? { key, rota: key, roles: acc.roles } : null;
}

/** Send what is due, each re-checked as its leader now. Never throws. */
export async function sendDueScheduled(
	db: D1Database,
	env: Env,
	now = new Date()
): Promise<number> {
	let sent = 0;
	try {
		const { results } = await db
			.prepare(
				`SELECT id, room_id, author, body FROM chat_scheduled
				 WHERE sent_at IS NULL AND cancelled_at IS NULL AND send_at <= ? ORDER BY send_at LIMIT 20`
			)
			.bind(now.toISOString())
			.all<{ id: string; room_id: string; author: string; body: string }>();
		for (const s of results) {
			// Claim it first so a second pull never sends it twice.
			const claim = await db
				.prepare(`UPDATE chat_scheduled SET sent_at = ? WHERE id = ? AND sent_at IS NULL`)
				.bind(now.toISOString(), s.id)
				.run();
			if (!claim.meta?.changes) continue;
			const v = await viewerFor(db, s.author, env.ADMIN_EMAILS);
			const a = v ? await accessForRoom(db, v, s.room_id, now) : null;
			if (!v || !a?.ok || !a.oversee) continue;
			const r = await postMessage(db, v, a, s.body, now, { adminEmails: env.ADMIN_EMAILS });
			if (!r.ok) continue;
			await db
				.prepare(`UPDATE chat_scheduled SET message_id = ? WHERE id = ?`)
				.bind(r.id, s.id)
				.run();
			await notifyChat(env, a.roomId, r.rev);
			sent++;
		}
	} catch (e) {
		console.error('scheduled send failed', (e as Error)?.name);
	}
	return sent;
}

// ---------- reminders ----------

export interface Reminder {
	id: string;
	body: string;
	dueAt: string;
}

/** This person's reminders in a room whose time has come and are not done. Only theirs. */
export async function dueReminders(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	now = new Date()
): Promise<Reminder[]> {
	const { results } = await db
		.prepare(
			`SELECT id, body, due_at AS dueAt FROM chat_reminders
			 WHERE person = ? AND room_id = ? AND done_at IS NULL AND due_at <= ? ORDER BY due_at LIMIT 10`
		)
		.bind(v.key, roomId, now.toISOString())
		.all<Reminder>()
		.catch(() => ({ results: [] as Reminder[] }));
	return results;
}

/**
 * "Remind me" on one message (20 minutes, 1 hour, tomorrow 9:00, next Sunday 8:00): a row in the
 * same private store as `/remind`, only this person's, drawn in this room's strip. The message
 * must be a shown one of the room the door opened; its first words are the reminder.
 */
export async function remindOnMessage(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: unknown,
	when: unknown,
	now = new Date()
): Promise<{ ok: true; at: string } | { ok: false; message: string }> {
	const at = remindAt(when, now);
	if (!at) return { ok: false, message: 'Pick one of the times offered.' };
	const id = Number(messageId);
	if (!Number.isSafeInteger(id) || id <= 0)
		return { ok: false, message: 'That is not available now.' };
	const m = await db
		.prepare(
			`SELECT body FROM chat_messages WHERE id = ? AND room_id = ? AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(id, a.roomId)
		.first<{ body: string }>();
	if (!m) return { ok: false, message: 'That is not available now.' };
	const open = await db
		.prepare(`SELECT COUNT(*) AS n FROM chat_reminders WHERE person = ? AND done_at IS NULL`)
		.bind(v.key)
		.first<{ n: number }>();
	if ((open?.n ?? 0) >= 20)
		return { ok: false, message: 'You have 20 reminders waiting. Tick some off first.' };
	const words = cleanLine(snippetOf(m.body, 120)) || 'a message';
	await db
		.prepare(
			`INSERT INTO chat_reminders (id, person, room_id, body, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`
		)
		.bind(`r_${hex(8)}`, v.key, a.roomId, `Look at: ${words}`, at, now.toISOString())
		.run();
	return { ok: true, at };
}

export async function doneReminder(db: D1Database, v: ChatViewer, id: unknown, now = new Date()) {
	if (typeof id !== 'string') return false;
	const r = await db
		.prepare(
			`UPDATE chat_reminders SET done_at = ? WHERE id = ? AND person = ? AND done_at IS NULL`
		)
		.bind(now.toISOString(), id, v.key)
		.run();
	return !!r.meta?.changes;
}

// ---------- slash commands ----------

export interface CommandReply {
	/** Shown only to the person who asked. */
	words: string;
	links?: { label: string; href: string }[];
	rows?: string[];
	/** The command posted something (a poll) instead of answering only the asker. */
	posted?: { roomId: string; rev: number };
}

const NO_FLOW = 'That is not something you can open from here.';

/** Minutes the church clock is behind UTC at `now` (for "tomorrow 9am"). */
function churchOffset(now: Date): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: CHURCH_TZ,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit'
	}).formatToParts(now);
	const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
	const local = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'));
	return Math.round((now.getTime() - local) / 60_000);
}

const isSet = (v: string | undefined) => !!v && v.trim() !== '' && v !== NOT_NEEDED;

/**
 * Run one slash command typed in a room. Each re-checks the capability of the flow it opens; the
 * answer goes only to the asker unless the command posts (a poll).
 */
export async function runCommand(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	text: string,
	opts: { adminEmails?: string; now?: Date } = {}
): Promise<CommandReply | null> {
	const cmd = parseCommand(text);
	if (!cmd) return null;
	const now = opts.now ?? new Date();
	switch (cmd.name) {
		case 'help':
			return {
				words: 'Commands you can type here. Only you see this.',
				rows: COMMANDS.map((c) => `${c.usage}: ${c.help}`)
			};
		case 'whos-on': {
			if (!a.crew) return { words: '/whos-on works in a Sunday crew room.' };
			const keys: SlotKey[] = [...serviceJobs(a.crew.service), ...CREATIVE_SLOT_KEYS];
			const rows = keys
				.filter((k) => isSet(a.crew!.slots[k]))
				.map((k) => `${jobName(JOBS[k].role)}: ${firstNameOf(a.crew!.slots[k] as string)}`);
			return {
				words: `${serviceName(a.crew.service)} crew${a.crew.time ? ` at ${a.crew.time}` : ''}.`,
				rows: rows.length ? rows : ['Nobody is on the rota for this service yet.']
			};
		}
		case 'cover':
			if (!can(v.roles, 'team.enter') || !v.rota) return { words: NO_FLOW };
			return {
				words: 'Can’t make a Sunday? This opens the usual flow, with who could cover first.',
				links: [{ label: 'I can’t make it', href: '/my/cant-make-it' }]
			};
		case 'away':
			if (!can(v.roles, 'team.enter') || !v.rota) return { words: NO_FLOW };
			return {
				words: 'Your away dates and the Sundays you would like.',
				links: [{ label: 'My availability', href: '/my/availability' }]
			};
		case 'checklist':
			if (!can(v.roles, 'checklists.use')) return { words: NO_FLOW };
			return {
				words: 'Your job’s checklist for the next Sunday you are on.',
				links: [{ label: 'Open my checklist', href: '/my/checklist' }]
			};
		case 'gear': {
			if (!can(v.roles, 'gear.read')) return { words: NO_FLOW };
			const q = cmd.args.trim().toLowerCase().slice(0, 40);
			if (q.length < 2) return { words: 'Type a word or two after /gear, like /gear hdmi.' };
			const like = `%${q.replace(/[%_\\]/g, '')}%`;
			const { results } = await db
				.prepare(
					`SELECT id, name, room, state FROM gear WHERE archived_at IS NULL
					 AND (lower(name) LIKE ?1 OR lower(purpose) LIKE ?1) ORDER BY name LIMIT 6`
				)
				.bind(like)
				.all<{ id: string; name: string; room: string; state: string }>()
				.catch(() => ({
					results: [] as { id: string; name: string; room: string; state: string }[]
				}));
			if (!results.length) return { words: `Nothing on the gear list matches "${q}".` };
			return {
				words: `Gear matching "${q}":`,
				links: results.map((g) => ({
					label: `${g.name}${g.room ? `, ${g.room}` : ''}${g.state === 'out' ? ' (out of use)' : g.state === 'watch' ? ' (keep an eye on it)' : ''}`,
					href: `/my/gear/${encodeURIComponent(g.id)}`
				}))
			};
		}
		case 'poll': {
			if (!a.mayPost) return { words: 'Posting is closed in this room.' };
			const p = parsePoll(cmd.args);
			if (!p) return { words: 'Write it as /poll Question | First choice | Second choice' };
			const r = await postMessage(db, v, a, '', now, {
				poll: { question: p.question, options: p.options, hours: 24 },
				adminEmails: opts.adminEmails
			});
			if (!r.ok)
				return { words: 'That poll could not be posted. Check the choices and try again.' };
			return { words: 'Poll posted.', posted: { roomId: a.roomId, rev: r.rev } };
		}
		case 'remind': {
			const r = parseRemind(cmd.args, now, churchOffset(now));
			if (!r)
				return {
					words:
						'Try "/remind me tomorrow 9am bring the HDMI", "/remind me in 2 hours call Pat" or "/remind me sunday 8am arrive early".'
				};
			const open = await db
				.prepare(`SELECT COUNT(*) AS n FROM chat_reminders WHERE person = ? AND done_at IS NULL`)
				.bind(v.key)
				.first<{ n: number }>();
			if ((open?.n ?? 0) >= 20)
				return { words: 'You have 20 reminders waiting. Tick some off first.' };
			await db
				.prepare(
					`INSERT INTO chat_reminders (id, person, room_id, body, due_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`
				)
				.bind(
					`r_${hex(8)}`,
					v.key,
					a.roomId,
					cleanLine(r.words),
					r.at.toISOString(),
					now.toISOString()
				)
				.run();
			const when = r.at.toLocaleString('en-US', {
				timeZone: CHURCH_TZ,
				weekday: 'short',
				month: 'short',
				day: 'numeric',
				hour: 'numeric',
				minute: '2-digit'
			});
			return { words: `I will remind you here on ${when}. Only you will see it.` };
		}
	}
	return null;
}

// ---------- group mentions ----------

/**
 * `@camera`, `@this-sunday-crew`, `@leaders`...: worked out at send time from the Training tab and
 * the mirror, and stored only for people this room's own door lets in. Never the writer. At most 80
 * people a message. Never throws.
 */
export async function storeGroupMentions(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	body: string,
	adminEmails: string | undefined,
	now = new Date()
): Promise<number> {
	const groups = groupMentions(body);
	if (!groups.length || a.kind === 'dm') return 0;
	let stored = 0;
	try {
		const names = new Set<string>();
		// Names reached only through @leaders must hold chat.oversee themselves.
		const viaGroup = new Set<string>();
		for (const g of groups) {
			const job = groupJob(g);
			if (job) for (const n of await peopleInJob(db, job)) viaGroup.add(n);
			else if (g === 'this-sunday-crew') {
				const crews = a.crew ? [a.crew] : await crewRoomsNow(db, now);
				for (const c of crews) for (const n of c.crew) viaGroup.add(n);
			} else if (g === 'room') {
				// Only a leader may ping the whole room; the room's own door still filters below.
				if (!can(v.roles, 'chat.oversee')) continue;
				const { results } = await db
					.prepare(`SELECT rota FROM people WHERE email != '' LIMIT 200`)
					.all<{ rota: string }>();
				for (const p of results) viaGroup.add(p.rota);
			} else if (g === 'leaders') {
				const { results } = await db
					.prepare(`SELECT rota FROM people WHERE email != '' LIMIT 200`)
					.all<{ rota: string }>();
				for (const p of results) names.add(p.rota);
			}
		}
		const at = now.toISOString();
		for (const n of viaGroup) names.add(n);
		for (const name of [...names].slice(0, 200)) {
			if (stored >= 80) break;
			if (name === v.key) continue;
			const them = await viewerFor(db, name, adminEmails);
			if (!them) continue;
			if (!viaGroup.has(name) && !can(them.roles, 'chat.oversee')) continue;
			if (!(await accessForRoom(db, them, a.roomId, now)).ok) continue;
			const r = await db
				.prepare(
					`INSERT OR IGNORE INTO chat_mentions (message_id, person, room_id, at) VALUES (?, ?, ?, ?)`
				)
				.bind(messageId, name, a.roomId, at)
				.run();
			stored += r.meta?.changes ? 1 : 0;
		}
	} catch (e) {
		console.error('group mentions failed', (e as Error)?.name);
	}
	return stored;
}

// ---------- pack-down handoff ----------

/** The pack-down note in a crew room: posted as the person's own message. */
export async function postHandoff(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	raw: Record<string, unknown>,
	adminEmails: string | undefined,
	now = new Date()
): Promise<Change & { broken?: boolean }> {
	if (!a.crew || !a.mayPost) return { ok: false, message: 'The pack-down note is for crew rooms.' };
	const body = handoffBody(raw);
	if (!body) return { ok: false, message: 'Fill in at least one line.' };
	const r = await postMessage(db, v, a, body, now, { adminEmails });
	if (!r.ok) return { ok: false, message: 'That could not be sent. Try again in a minute.' };
	return { ok: true, roomId: a.roomId, rev: r.rev, broken: !!cleanLine(raw.broken) };
}

// ---------- bulk leave ----------

/** Mute (level Nothing) every room this person can leave quietly: no message in 30 days. */
export async function leaveQuietRooms(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<number> {
	const list = await listRooms(db, v, now);
	if (!list) return 0;
	const cut = new Date(now.getTime() - 30 * 864e5).toISOString();
	let n = 0;
	for (const r of list.rooms) {
		if (r.kind === 'sunday' || r.kind === 'ask' || (r.lastAt && r.lastAt >= cut)) continue;
		if (await setRoomPref(db, v, r.id, { level: 'nothing' }, now)) n++;
	}
	return n;
}

// ---------- incoming webhooks ----------

export interface HookItem {
	id: string;
	room: string;
	label: string;
	createdAt: string;
	lastAt: string | null;
	uses: number;
}

export async function listHooks(db: D1Database, v: ChatViewer): Promise<HookItem[]> {
	if (!can(v.roles, 'chat.oversee')) return [];
	const { results } = await db
		.prepare(
			`SELECT id, room_id AS room, label, created_at AS createdAt, last_at AS lastAt, uses FROM chat_hooks
			 WHERE revoked_at IS NULL ORDER BY created_at DESC LIMIT 60`
		)
		.all<HookItem>()
		.catch(() => ({ results: [] as HookItem[] }));
	return results;
}

/** Make a webhook for a room. The token is returned ONCE; only its salted hash is kept. */
export async function createHook(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	label: unknown,
	now = new Date()
): Promise<{ ok: true; id: string; token: string } | { ok: false; message: string }> {
	if (!can(v.roles, 'chat.oversee')) return { ok: false, message: 'Webhooks are for leaders.' };
	if (!isRoomId(roomId) || roomId.startsWith('dm:') || isPrivateHubRoom(roomId))
		return { ok: false, message: 'Pick a room.' };
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || !roomRow(roomId)) return { ok: false, message: 'Pick a room you can open.' };
	const l = cleanLine(label).slice(0, 40);
	if (!l) return { ok: false, message: 'Give it a short name, like "Planning Center".' };
	const n = await db
		.prepare(`SELECT COUNT(*) AS n FROM chat_hooks WHERE room_id = ? AND revoked_at IS NULL`)
		.bind(roomId)
		.first<{ n: number }>();
	if ((n?.n ?? 0) >= MAX_HOOKS_PER_ROOM)
		return { ok: false, message: `A room holds ${MAX_HOOKS_PER_ROOM} webhooks. Revoke one first.` };
	const id = `h_${hex(8)}`;
	const token = hex(20);
	const salt = hex(8);
	await db
		.prepare(
			`INSERT INTO chat_hooks (id, room_id, label, salt, hash, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, roomId, l, salt, await sha256(`${salt}:${token}`), v.key, now.toISOString())
		.run();
	await audit(db, v.key, 'chatHook', { id, room: roomId });
	return { ok: true, id, token };
}

export async function revokeHook(db: D1Database, v: ChatViewer, id: unknown, now = new Date()) {
	if (!can(v.roles, 'chat.oversee') || !isHookId(id)) return false;
	const r = await db
		.prepare(`UPDATE chat_hooks SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL`)
		.bind(now.toISOString(), id)
		.run();
	if (r.meta?.changes) await audit(db, v.key, 'chatHookOff', { id });
	return !!r.meta?.changes;
}

const sameText = (a: string, b: string) => {
	if (a.length !== b.length) return false;
	let d = 0;
	for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return d === 0;
};

export type HookOutcome = 'ok' | 'missing' | 'limit' | 'empty' | 'off';

/**
 * A line from an incoming webhook. The id, the token and the hash are checked, and the hourly limit
 * read, BEFORE anything is written. Words become one plain line through `postHubLine`.
 */
export async function receiveHook(
	db: D1Database,
	env: Env,
	id: unknown,
	token: unknown,
	payload: unknown,
	now = new Date()
): Promise<HookOutcome> {
	if (!isHookId(id) || !isHookToken(token)) return 'missing';
	const h = await db
		.prepare(`SELECT room_id, label, salt, hash, revoked_at FROM chat_hooks WHERE id = ?`)
		.bind(id)
		.first<{
			room_id: string;
			label: string;
			salt: string;
			hash: string;
			revoked_at: string | null;
		}>()
		.catch(() => null);
	if (!h || h.revoked_at || !sameText(await sha256(`${h.salt}:${token}`), h.hash)) return 'missing';
	if (!chatHubOn(await getHubSettings(db))) return 'off';
	const p = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
	const words = cleanLine(p.text ?? p.message ?? p.content);
	if (!words) return 'empty';
	const at = now.toISOString();
	// ONE guarded insert: the row goes in only while fewer than HOOK_PER_HOUR are in the last hour,
	// so two posts racing for the last place cannot both get it.
	const slot = await db
		.prepare(
			`INSERT INTO chat_hook_uses (hook_id, at)
			 SELECT ?1, ?2 WHERE (SELECT COUNT(*) FROM chat_hook_uses WHERE hook_id = ?1 AND at > ?3) < ?4`
		)
		.bind(id, at, new Date(now.getTime() - 3600_000).toISOString(), HOOK_PER_HOUR)
		.run();
	if (!slot.meta?.changes) return 'limit';
	await db
		.prepare(`UPDATE chat_hooks SET last_at = ?, uses = uses + 1 WHERE id = ?`)
		.bind(at, id)
		.run();
	await postHubLine(
		db,
		{
			kind: 'webhook',
			key: lineKey('webhook', id, hex(6)),
			room: h.room_id,
			text: `${h.label}: ${words}`
		},
		{ env, now, settingsOn: true }
	);
	return 'ok';
}

// ---------- workflows ----------

export interface WorkflowItem {
	id: string;
	room: string;
	words: string;
}

export async function listWorkflows(db: D1Database, v: ChatViewer): Promise<WorkflowItem[]> {
	if (!can(v.roles, 'chat.oversee')) return [];
	const { results } = await db
		.prepare(
			`SELECT id, room_id, trigger_kind, trigger_value, action_kind, words FROM chat_workflows
			 WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT ?`
		)
		.bind(MAX_WORKFLOWS)
		.all<{
			id: string;
			room_id: string;
			trigger_kind: string;
			trigger_value: string;
			action_kind: string;
			words: string;
		}>()
		.catch(() => ({ results: [] as never[] }));
	return results.map((w) => ({
		id: w.id,
		room: w.room_id,
		words: workflowWords({
			trigger: w.trigger_kind as WorkflowInput['trigger'],
			when: w.trigger_value,
			action: w.action_kind as WorkflowInput['action'],
			words: w.words
		})
	}));
}

export async function createWorkflow(
	db: D1Database,
	v: ChatViewer,
	raw: Record<string, unknown>,
	now = new Date()
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
	if (!can(v.roles, 'chat.oversee')) return { ok: false, message: 'Workflows are for leaders.' };
	const c = cleanWorkflow(raw);
	if (!c.ok) return c;
	if (!isRoomId(c.w.room) || c.w.room.startsWith('dm:') || !roomRow(c.w.room))
		return { ok: false, message: 'Pick a room.' };
	if (!(await accessForRoom(db, v, c.w.room, now)).ok)
		return { ok: false, message: 'Pick a room you can open.' };
	const n = await db
		.prepare(`SELECT COUNT(*) AS n FROM chat_workflows WHERE archived_at IS NULL`)
		.first<{ n: number }>();
	if ((n?.n ?? 0) >= MAX_WORKFLOWS)
		return { ok: false, message: `The hub keeps ${MAX_WORKFLOWS} workflows.` };
	const id = `w_${hex(8)}`;
	// A team-join workflow starts from now: people already on the team are not welcomed again.
	const last = c.w.trigger === 'team-join' ? now.toISOString() : '';
	await db
		.prepare(
			`INSERT INTO chat_workflows (id, room_id, trigger_kind, trigger_value, action_kind, words, created_by, created_at, last_key)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			c.w.room,
			c.w.trigger,
			c.w.when,
			c.w.action,
			c.w.words,
			v.key,
			now.toISOString(),
			last
		)
		.run();
	await audit(db, v.key, 'chatWorkflow', { id, room: c.w.room });
	return { ok: true, id };
}

export async function archiveWorkflow(
	db: D1Database,
	v: ChatViewer,
	id: unknown,
	now = new Date()
) {
	if (!can(v.roles, 'chat.oversee') || typeof id !== 'string') return false;
	const r = await db
		.prepare(`UPDATE chat_workflows SET archived_at = ? WHERE id = ? AND archived_at IS NULL`)
		.bind(now.toISOString(), id)
		.run();
	if (r.meta?.changes) await audit(db, v.key, 'chatWorkflowOff', { id });
	return !!r.meta?.changes;
}

function actionText(action: string, words: string): { text: string; href: string } {
	if (action === 'checklist') {
		const j = JOB_ROOMS.find((x) => x.key === words);
		return {
			text: `Reminder: run through the ${j?.job ?? ''} checklist before Sunday.`,
			href: '/my/checklist'
		};
	}
	return { text: words, href: '' };
}

async function runLineWorkflows(
	db: D1Database,
	kind: string,
	key: string,
	opts: { env?: Env; now?: Date }
): Promise<void> {
	const { results } = await db
		.prepare(
			`SELECT id, room_id, action_kind, words FROM chat_workflows
			 WHERE archived_at IS NULL AND trigger_kind = 'line' AND trigger_value = ?`
		)
		.bind(kind)
		.all<{ id: string; room_id: string; action_kind: string; words: string }>()
		.catch(() => ({ results: [] as never[] }));
	for (const w of results) {
		const t = actionText(w.action_kind, w.words);
		await postHubLine(
			db,
			{ kind: 'workflow', key: lineKey('workflow', w.id, key), room: w.room_id, ...t },
			opts
		);
	}
}

/** Church-time day, HH:MM and date. */
function churchNow(now: Date) {
	const p = new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		weekday: 'short'
	}).formatToParts(now);
	const g = (t: string) => p.find((x) => x.type === t)?.value ?? '';
	const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday'));
	return {
		day,
		hhmm: `${g('hour')}:${g('minute')}`,
		date: `${g('year')}-${g('month')}-${g('day')}`
	};
}

/** Weekly and team-join workflows, from the pull. Never throws. */
export async function runWorkflows(db: D1Database, env: Env, now = new Date()): Promise<number> {
	let ran = 0;
	try {
		const local = churchNow(now);
		const { results } = await db
			.prepare(
				`SELECT id, room_id, trigger_kind, trigger_value, action_kind, words, last_key FROM chat_workflows
				 WHERE archived_at IS NULL AND trigger_kind IN ('weekly', 'team-join')`
			)
			.all<{
				id: string;
				room_id: string;
				trigger_kind: string;
				trigger_value: string;
				action_kind: string;
				words: string;
				last_key: string;
			}>();
		for (const w of results) {
			if (w.trigger_kind === 'weekly') {
				const due = weeklyDue(w.trigger_value, local);
				if (!due || w.last_key === due) continue;
				const claim = await db
					.prepare(`UPDATE chat_workflows SET last_key = ? WHERE id = ? AND last_key = ?`)
					.bind(due, w.id, w.last_key)
					.run();
				if (!claim.meta?.changes) continue;
				const t = actionText(w.action_kind, w.words);
				ran += await postHubLine(
					db,
					{ kind: 'workflow', key: lineKey('workflow', w.id, due), room: w.room_id, ...t },
					{ env, now }
				);
			} else {
				// Someone joined a team (a stored team_members row after the last run): no name.
				const since = w.last_key || now.toISOString();
				const n = await db
					.prepare(
						`SELECT COUNT(*) AS n, MAX(created_at) AS last FROM team_members
						 WHERE team = ? AND archived_at IS NULL AND created_at > ?`
					)
					.bind(w.trigger_value, since)
					.first<{ n: number; last: string | null }>()
					.catch(() => null);
				if (!n?.n || !n.last) continue;
				const claim = await db
					.prepare(`UPDATE chat_workflows SET last_key = ? WHERE id = ? AND last_key = ?`)
					.bind(n.last, w.id, w.last_key)
					.run();
				if (!claim.meta?.changes) continue;
				const t = actionText(w.action_kind, w.words);
				ran += await postHubLine(
					db,
					{ kind: 'workflow', key: lineKey('workflow', w.id, n.last), room: w.room_id, ...t },
					{ env, now }
				);
			}
		}
	} catch (e) {
		console.error('workflows failed', (e as Error)?.name);
	}
	return ran;
}

// ---------- outside services (the integrations outbox) ----------

/** Turn the integrations build's stored events into lines, then stamp them. Never throws. */
export async function drainHubEvents(db: D1Database, env: Env, now = new Date()): Promise<number> {
	let n = 0;
	try {
		if (!chatHubOn(await getHubSettings(db))) return 0;
		const events = await takeHubEvents(db, 30);
		if (!events.length) return 0;
		const crews = (await crewRoomsNow(db, now))
			.filter((c) => c.phase !== 'archived')
			.map((c) => c.roomId);
		const taken: number[] = [];
		for (const e of events as (HubEvent & { id: number })[]) {
			const room =
				e.room === 'leaders'
					? [LEADERS_ROOM]
					: e.room === 'event' && e.subject
						? [`thread:event:${e.subject}`]
						: e.room === 'crew' || e.room === 'recap'
							? crews
							: [];
			if (room.length)
				n += await postHubLine(
					db,
					{ kind: 'outside', key: lineKey('outside', e.key), room, text: e.text, href: e.href },
					{ env, now, settingsOn: true }
				);
			taken.push(e.id);
		}
		await markHubEventsTaken(db, taken, now);
	} catch (e) {
		console.error('hub events drain failed', (e as Error)?.name);
	}
	return n;
}

// ---------- meet someone ----------

export async function meetChoice(db: D1Database, v: ChatViewer): Promise<boolean> {
	const r = await db
		.prepare(`SELECT opted_in FROM chat_meet WHERE person = ?`)
		.bind(v.key)
		.first<{ opted_in: number }>()
		.catch(() => null);
	return !!r?.opted_in;
}

/** Opt in or out of the monthly pairing. Adults on the Roster only. */
export async function setMeet(db: D1Database, v: ChatViewer, on: boolean, now = new Date()) {
	if (!v.rota || v.key !== v.rota || (await isMinorNow(db, v.rota))) return false;
	await db
		.prepare(
			`INSERT INTO chat_meet (person, opted_in, at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (person) DO UPDATE SET opted_in = ?2, at = ?3`
		)
		.bind(v.key, on ? 1 : 0, now.toISOString())
		.run();
	return true;
}

/** On the first days of a month, pair people who opted in with someone on another team. Never throws. */
export async function runMeetPairs(db: D1Database, env: Env, now = new Date()): Promise<number> {
	let made = 0;
	try {
		const s = await getHubSettings(db);
		if (!chatHubOn(s) || !s.chatDirect) return 0;
		const local = churchNow(now);
		if (Number(local.date.slice(8, 10)) > 3) return 0;
		const month = local.date.slice(0, 7);
		const done = await db
			.prepare(`SELECT 1 AS x FROM chat_meet_pairs WHERE month = ? LIMIT 1`)
			.bind(month)
			.first<{ x: number }>();
		if (done) return 0;
		const { results } = await db
			.prepare(`SELECT person FROM chat_meet WHERE opted_in = 1 LIMIT 120`)
			.all<{ person: string }>();
		const people: { key: string; team: string; v: ChatViewer }[] = [];
		for (const r of results) {
			if (await isMinorNow(db, r.person)) continue;
			const v = await viewerFor(db, r.person, env.ADMIN_EMAILS);
			if (!v) continue;
			people.push({ key: r.person, team: chatTeamsOf(v.roles, false)[0] ?? 'av', v });
		}
		for (const [a, b] of pairUp(people, month)) {
			const va = people.find((p) => p.key === a)!.v;
			const claim = await db
				.prepare(`INSERT OR IGNORE INTO chat_meet_pairs (month, a, b, at) VALUES (?, ?, ?, ?)`)
				.bind(month, a, b, now.toISOString())
				.run();
			if (!claim.meta?.changes) continue;
			const dm = await openDm(db, va, [b], env.ADMIN_EMAILS, now);
			if (!dm.ok) continue;
			await db
				.prepare(`UPDATE chat_meet_pairs SET room_id = ? WHERE month = ? AND a = ?`)
				.bind(dm.id, month, a)
				.run();
			made++;
		}
	} catch (e) {
		console.error('meet pairs failed', (e as Error)?.name);
	}
	return made;
}

// ---------- the pull ----------

/** Everything build C does on the 5-minute pull. Never throws. */
export async function runChatHub(db: D1Database, env: Env, now = new Date()): Promise<void> {
	try {
		if (!chatHubOn(await getHubSettings(db))) return;
		await sendDueScheduled(db, env, now);
		await runWorkflows(db, env, now);
		await drainHubEvents(db, env, now);
		await runMeetPairs(db, env, now);
	} catch (e) {
		console.error('chat hub pull failed', (e as Error)?.name);
	}
}

/**
 * The chat half of a filtered search (build E; `searchChatFiltered` in search/query.ts): a fixed
 * predicate on a search unit `u` whose ref is `chat:<message>[:<file>]`. The typed values are the
 * bound parameters ?6 to ?10 (see `chatFilterBinds`), never part of this text. It lives here
 * because only this module, chat.ts and chat-notify.ts may name the chat tables.
 */
export const CHAT_FILTER_EXISTS = `EXISTS (
		  SELECT 1 FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id
		  WHERE m.id = CAST(substr(u.ref, 6) AS INTEGER)
		    AND (?6 = '' OR LOWER(m.author) = ?6 OR LOWER(m.author) LIKE ?6 || ' %')
		    AND (?7 = '' OR r.id = ?7 OR r.id = 'hub:' || ?7 OR r.id = 'job:' || ?7 OR r.id = 'team:' || ?7
		         OR REPLACE(LOWER(r.title), ' ', '-') = ?7)
		    AND (?8 = 0 OR EXISTS (SELECT 1 FROM chat_files cf WHERE cf.message_id = m.id AND cf.archived_at IS NULL))
		    AND (?9 = 0 OR EXISTS (SELECT 1 FROM chat_pictures cp WHERE cp.message_id = m.id)
		         OR EXISTS (SELECT 1 FROM chat_files cf WHERE cf.message_id = m.id AND cf.archived_at IS NULL AND cf.kind = 'picture'))
		    AND (?10 = 0 OR m.body LIKE '%http://%' OR m.body LIKE '%https://%')
		    AND (?13 = '' OR EXISTS (SELECT 1 FROM chat_saved sv
		         WHERE sv.message_id = m.id AND sv.person = ?13 AND sv.removed_at IS NULL))
		)`;

/**
 * The values for ?6 to ?10 of `CHAT_FILTER_EXISTS`, in order (?11 and ?12 are the day bounds and
 * ?13 is `savedBy`, which the caller appends): `is:saved` binds the asker's own key, never a typed one.
 */
export const chatFilterBinds = (f: ChatFilters): (string | number)[] => [
	f.from,
	f.room,
	f.hasFile ? 1 : 0,
	f.hasPicture ? 1 : 0,
	f.hasLink ? 1 : 0
];
