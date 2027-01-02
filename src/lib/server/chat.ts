// Team chat on the server: the ONLY module that reads or writes the chat tables (migrations 0144
// and 0150). A spec checks that. Plan: docs/CHAT-PLAN.md; docs/REFERENCE.md "Team chat".
//
// Rules it keeps (docs/FEATURE-RULES.md "Team chat"):
//  - The person is always the viewer built from `locals` (`personKey`), never a form field.
//  - Whether a room opens at all is `accessForRoom`: off switch, a minor while chatMinors is off,
//    the capability, and then the room's OWN check (a thread asks the thing it is about, a team
//    room asks the person's team roles, the Leaders room asks `chat.oversee`, an ask asks
//    whether you are its asker or a chat leader). Every load and
//    action calls it again; nothing trusts the page. There is no second access path: lists,
//    mentions and notices all go through it.
//  - Nothing is deleted. A writer takes their own message down, a leader hides one; both stay for
//    leaders. Rooms are archived. Reactions are taken back (removed_at). Audit rows carry ids only.
//  - Reads only move forward; the socket carries a room id and a counter, never words.
//
// Adding a room kind (as step 3 did with `sunday`, `sundayRoom`, and step 5 with `ask`, `askRoom`):
// add it to `ROOM_KINDS` and `isRoomId` in chat.ts, write a resolver beside `teamRoom` that
// returns a `RoomAccess`, add one branch to `accessForRoom` and one to `readableAmong` (search
// and oversight); list it in `listRooms`. Posting, threads, reactions, pins, pictures, mentions,
// reading, the ticket and the screens (`ChatRoom.svelte`) then work unchanged.
//
// Pictures (step 5): `chat_pictures`, one per message, bytes in R2 under `chat/` after
// `stripLocation`; served only by `chatPicture` through `accessForRoom`, and a hidden or taken
// down message's picture only to `chat.oversee`. Never public, never search.
import { can, mayLead, type AnyRole } from '#lib/capabilities.js';
import {
	CHAT_LEADER_LABELS,
	defaultTopic,
	LEADERS_ROOMS,
	leadersRoomTeam,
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
	HISTORY_PAGE,
	AROUND_SPAN,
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
	type ThreadKind,
	MAX_REPORTS_PER_DAY,
	cleanReason,
	type MessageState,
	type ReportOutcome,
	ASK_LABEL,
	BODY_WORDS,
	PICTURE_WORDS,
	POST_WORDS,
	MAX_ASKS_LISTED,
	MAX_PICTURE_BYTES,
	PICTURE_MIMES,
	isPictureId,
	pictureAlt,
	pictureUrl,
	type PictureProblem,
	DM_LABEL,
	DM_REPORT_CONTEXT,
	MAX_DM_PEOPLE,
	dmNameOf,
	isDmRoomId,
	presenceOf,
	snippetOf,
	SHELVED_ROOMS,
	type AutoRoom,
	type Presence
} from '#lib/chat.js';
import { imageSize } from '#lib/editor/image-size.js';
import { stillTyping } from '#lib/chat-typing.js';
import {
	DEFAULT_PREFS,
	MAX_DRAFT,
	cleanAlt,
	cleanPrefs,
	isFavRef,
	isLevel,
	levelFor,
	muted,
	muteUntil,
	plainWords,
	type ChatPrefs,
	type Level
} from '#lib/chat-prefs.js';
import { minorKey, teamPhotoAllowed } from '#lib/minors.js';
import { MEDIA_LIMITS, createMedia } from './media.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { audit, todayIso } from './db.js';
import { getHubSettings, youthAccountOn } from './hub-settings.js';
import { chatMinorsNow, isMinorNow } from './minors.js';
import { accessByEmail } from './sign-in-access.js';
import { stripLocation, walkGif } from './strip-location.js';
import { signChatTicket } from '../../../workers/realtime/src/chat.js';
import { guestLeaders } from './chat-leaders.js';
import { crewFacts, crewFactsMany, crewRoomsNow, type CrewFacts } from './chat-crew.js';
import { churchTimeToUtc } from '#lib/service-status.js';
import type { CrewPhase } from '#lib/service-day.js';
import {
	DAILY_FILE_BYTES,
	FILE_WORDS,
	MAX_FILES,
	MAX_TRANSCRIPT,
	MAX_TRANSCRIPTS_PER_DAY,
	MAX_VOICE_MS,
	attachUrl,
	checkFile,
	cleanFileName,
	extOf,
	isAttachId,
	type FileKind,
	type FileProblem
} from '#lib/chat-attach.js';
import {
	CARD_WORDS,
	MAX_OPTIONS,
	POLL_WORDS,
	cleanOption,
	cleanPoll,
	countsShown,
	isCardAnswer,
	isCardKind,
	type CardAnswer,
	type CardKind,
	type CardView,
	type PollProblem
} from '#lib/chat-poll.js';
import { firstLink, isPreviewId, previewThumbUrl, videoOf } from '#lib/chat-preview.js';
import { placesFor } from '#lib/hub-places.js';
import { eventTimeWords, onTeams, readableTeams, type HubEvent } from '#lib/events.js';
import { jobsFor, type Shoot } from '#lib/shoots.js';
import { dayDate } from '#lib/team.js';
import { isGuestKey } from '#lib/worship-access.js';
import { eventRoleJobs, getEvent, listEvents, takePlace } from './events.js';
import { claimShoot, getShoot, listShoots } from './shoots.js';
import { transcribe } from './captions.js';
import type { AiBinding } from './worship-ai.js';
import { fetchPreview } from './chat-link-fetch.js';
import { pinLine, renameLine } from './chat-lines.js';
import {
	FORUM_TAGS,
	HUB_AUTHOR,
	HUB_ROOMS,
	JOB_ROOMS,
	NO_RULES,
	hubDef,
	hubRoomId,
	inJobRoom,
	jobDef,
	jobRoomId,
	type JobRoomKey,
	slowWords,
	type RoomRules
} from '#lib/chat-hub.js';
import { firstRooms, jobWordsOf, upcomingEvents, type FirstFacts } from './chat-made.js';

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
			/** An "Ask the leaders" thread (step 5): is it the viewer's own, and the asker's first name. */
			ask?: { mine: boolean; asker: string };
			/** The room's topic line (team, custom and Leaders rooms); '' when none is set. */
			topic?: string;
			/**
			 * A direct message: its members' person keys (SERVER SIDE ONLY, never sent to a page as
			 * they are), whether it is a group, and whether someone has named it.
			 */
			dm?: { members: string[]; others: string[]; group: boolean; named: boolean };
			/** Build C: a room that makes itself (hub, job, First Sunday): its category and card. */
			made?: { category: string; forum: boolean; rules: string[]; sem: string };
			/** Build C: slow mode, leaders-only posting and freeze, as this room has them. */
			rules?: RoomRules;
	  }
	| { ok: false; reason: Refusal };
export type OkAccess = Extract<RoomAccess, { ok: true }>;

const no = (reason: Refusal): RoomAccess => ({ ok: false, reason });

interface Gate {
	youthOn: boolean;
	minor: boolean;
	/** chatDirect is on (and teamChat): direct messages exist at all. */
	direct: boolean;
	/** chatHubRooms is on (and teamChat): build C's made rooms exist at all. */
	hub: boolean;
}

/** The gates every room shares: the switch, the capability, and young people while chatMinors is off. */
async function entry(db: D1Database, v: ChatViewer): Promise<Refusal | Gate> {
	// The under-18 check starts beside the settings (the settings are usually a shared-cache hit);
	// it is only used for someone chat is open to.
	const allowed = !!v.key && can(v.roles, 'chat.read');
	const minorP = allowed && v.rota ? isMinorNow(db, v.rota) : Promise.resolve(false);
	minorP.catch(() => {});
	const s = await getHubSettings(db);
	if (!s.teamChat) return 'off';
	if (!allowed) return 'forbidden';
	const minor = await minorP;
	if (!s.chatMinors && minor) return 'minor';
	return { youthOn: s.youthAccount, minor, direct: !!s.chatDirect, hub: !!s.chatHubRooms };
}

/** May this viewer have direct messages at all? An adult on the Roster, chatDirect on. Never a minor, whatever chatMinors says. */
const dmViewer = (v: ChatViewer, gate: Gate) =>
	gate.direct && !gate.minor && !!v.rota && v.key === v.rota && can(v.roles, 'chat.read');

/** True when chat is open to this person (switch on, capability, not a young person while chatMinors is off). */
export async function chatOpenFor(db: D1Database, v: ChatViewer): Promise<boolean> {
	return typeof (await entry(db, v)) !== 'string';
}

/**
 * How this person writes to the leaders from a "Who can" line (docs/DESIGN.md "Who can"): their own
 * "Ask the leaders" conversation, a direct message for somebody who leads a team (they have no such
 * conversation: they read everybody else's), or not at all.
 */
export async function leaderDoor(db: D1Database, v: ChatViewer): Promise<'ask' | 'direct' | null> {
	const gate = await entry(db, v);
	if (typeof gate === 'string' || !can(v.roles, 'chat.post')) return null;
	if (!isAskLeader(v.roles)) return 'ask';
	return dmViewer(v, gate) ? 'direct' : null;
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
	const roles = (await eventRoleJobs(db, [id])).get(id) ?? [];
	if (!mayReadEventThread(v.roles, { team, draft: !!e.draft, roles }, youthOn))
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
	created_by?: string;
	topic?: string;
	dm_key?: string | null;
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

/**
 * A Leaders room, one per team (`leadersRoomId`: AV, Creative, Worship): that team's leads only
 * (`mayLead`; admins lead every team, coordinators are AV leads). Worship leads no longer read
 * AV's room (2026-12-12), though they keep `chat.oversee` for moderation. An under-18 never gets in.
 */
function leadersRoom(v: ChatViewer, gate: Gate, roomId: string): RoomAccess {
	const team = leadersRoomTeam(roomId);
	if (!team || gate.minor) return no('forbidden');
	if (!mayLead(v.roles, team)) return no('forbidden');
	return grant(
		v,
		{
			id: roomId,
			kind: 'leaders',
			title: `${CHAT_LEADER_LABELS[team]} leaders`,
			pin: mayManageRoom(v.roles, team === 'av' ? null : team)
		},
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

/** A leader for "Ask the leaders": the people who moderate or oversee chat (coordinators, admins). */
const isAskLeader = (roles: readonly AnyRole[]) =>
	can(roles, 'chat.oversee') || can(roles, 'chat.moderate');

/**
 * An "Ask the leaders" thread (`ask:<id>`, step 5): its asker (the room's `created_by`) and every
 * leader, never one leader alone, never anyone else. Under-18s pass `entry` only while chatMinors
 * is on, the same as every other room. No pins: it is a conversation, not a notice board.
 */
function askRoom(
	v: ChatViewer,
	roomId: string,
	row: { kind: string; created_by?: string } | null | undefined
): RoomAccess {
	if (!row || row.kind !== 'ask' || !row.created_by) return no('missing');
	const mine = row.created_by === v.key;
	if (!mine && !isAskLeader(v.roles)) return no('forbidden');
	const asker = firstNameOf(row.created_by.startsWith('guest:') ? '' : row.created_by);
	const a = grant(
		v,
		{ id: roomId, kind: 'ask', title: mine ? ASK_LABEL : `${asker} asked the leaders` },
		true
	);
	return { ...a, ask: { mine, asker } };
}

/**
 * A direct message (`dm:<id>`, 2026-12-05): its live members, and only them. PRIVATE from leaders:
 * no `oversee`, no `moderate` (a leader who is a member reads it as a member, never the record),
 * no pins. Never a young person, whatever chatMinors says: a minor viewer is refused here, and a
 * conversation where another member is now under 18 is read only. Every refusal is the same 404.
 */
function dmRoom(
	v: ChatViewer,
	roomId: string,
	row: { kind: string; title: string; dm_key?: string | null } | null | undefined,
	members: readonly string[],
	gate: Gate,
	minorOther: boolean
): RoomAccess {
	if (!row || row.kind !== 'dm') return no('missing');
	if (!dmViewer(v, gate) || !members.includes(v.key)) return no('forbidden');
	const others = members.filter((p) => p !== v.key);
	const title = row.title || dmNameOf(others.map(firstNameOf));
	const a = grant(v, { id: roomId, kind: 'dm', title }, others.length > 0 && !minorOther);
	return {
		...a,
		oversee: false,
		moderate: false,
		pin: false,
		dm: { members: [...members], others, group: !row.dm_key, named: !!row.title }
	};
}

/**
 * A hub room (`hub:<slug>`, build C): readers are anyone in chat holding one of the room's
 * capabilities (none listed: everyone in chat), plus leaders. Posting is everyone who reads, or only
 * leaders where the room says so. Exists only while chatHubRooms is on.
 */
function hubRoom(v: ChatViewer, roomId: string, gate: Gate): RoomAccess {
	const def = hubDef(roomId);
	if (!def || !gate.hub) return no('missing');
	const leader = can(v.roles, 'chat.oversee');
	if (!leader && def.read.length && !def.read.some((c) => can(v.roles, c))) return no('forbidden');
	const a = grant(
		v,
		{ id: roomId, kind: 'hub', title: def.label, pin: mayManageRoom(v.roles, null) },
		true
	);
	return {
		...a,
		mayPost: a.mayPost && (def.post === 'all' || leader),
		made: { category: def.category, forum: !!def.forum, rules: def.rules, sem: def.sem }
	};
}

/**
 * A job sub-room (`job:camera`, build C): the people whose Training tab says Trained or Training
 * for that job, read from their own row on every check, plus leaders.
 */
function jobRoom(
	v: ChatViewer,
	roomId: string,
	gate: Gate,
	words: Partial<Record<JobRoomKey, string>>
): RoomAccess {
	const def = jobDef(roomId);
	if (!def || !gate.hub) return no('missing');
	if (!can(v.roles, 'chat.oversee') && !inJobRoom(words[def.key])) return no('forbidden');
	const a = grant(
		v,
		{ id: roomId, kind: 'job', title: def.label, pin: mayManageRoom(v.roles, null) },
		true
	);
	return {
		...a,
		made: {
			category: 'jobs',
			forum: false,
			rules: [
				`For everyone trained or learning ${def.job}. Share tips and ask questions.`,
				'The hub adds a line when this job\u2019s checklist changes.'
			],
			sem: 'chat-room-job'
		}
	};
}

/**
 * A First Sunday room (`first:<hash>`, build C): the newcomer, their buddy and leaders, open for two
 * weeks after their first Sunday, then read only for them for two more, then leaders only.
 */
function firstRoom(v: ChatViewer, f: FirstFacts | null, gate: Gate): RoomAccess {
	if (!f || !gate.hub) return no('missing');
	const leader = can(v.roles, 'chat.oversee');
	const theirs = !!v.rota && (v.rota === f.person || v.rota === f.buddy);
	if (!leader && (!theirs || f.phase === 'gone')) return no('forbidden');
	const a = grant(
		v,
		{ id: f.roomId, kind: 'first', title: 'first-sunday', pin: mayManageRoom(v.roles, null) },
		f.phase === 'open'
	);
	return {
		...a,
		made: {
			category: 'newcomers',
			forum: false,
			rules: [
				'A small room for a new person, their buddy and the leaders. Ask anything before and after your first Sunday.',
				'It stays open for two weeks after the first Sunday.'
			],
			sem: 'chat-room-first'
		}
	};
}

/** A First Sunday room's facts by id, or null. */
async function firstFacts(db: D1Database, roomId: string, now: Date): Promise<FirstFacts | null> {
	return (await firstRooms(db, todayIso(now))).find((f) => f.roomId === roomId) ?? null;
}

/** A room's own rules (slow mode, leaders only, frozen), or none. */
async function rulesOf(db: D1Database, roomId: string): Promise<RoomRules> {
	const r = await db
		.prepare(`SELECT slow, leaders_only, frozen_at FROM chat_room_rules WHERE room_id = ?`)
		.bind(roomId)
		.first<{ slow: number; leaders_only: number; frozen_at: string | null }>()
		.catch(() => null);
	return r ? { slow: r.slow, leadersOnly: !!r.leaders_only, frozen: !!r.frozen_at } : NO_RULES;
}

/** Apply a room's rules to what the viewer may do: frozen closes it, leaders only keeps leaders. */
function withRules(a: OkAccess, r: RoomRules): OkAccess {
	if (a.kind === 'dm' || a.kind === 'ask') return a;
	const leader = a.oversee || a.pin;
	const mayPost = a.mayPost && !r.frozen && (!r.leadersOnly || leader);
	return { ...a, mayPost, rules: r };
}

/** The live members of some direct messages, in one query. */
async function dmMembers(
	db: D1Database,
	roomIds: readonly string[]
): Promise<Map<string, string[]>> {
	const out = new Map<string, string[]>();
	if (!roomIds.length) return out;
	const { results } = await db
		.prepare(
			`SELECT room_id, person FROM chat_dm_members
			 WHERE left_at IS NULL AND room_id IN (SELECT value FROM json_each(?)) ORDER BY joined_at, person`
		)
		.bind(JSON.stringify(roomIds))
		.all<{ room_id: string; person: string }>();
	for (const r of results) out.set(r.room_id, [...(out.get(r.room_id) ?? []), r.person]);
	return out;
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
		.prepare(
			`SELECT kind, team, title, archived_at, created_by, topic, dm_key FROM chat_rooms WHERE id = ?`
		)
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
		else if (leadersRoomTeam(roomId)) a = leadersRoom(v, gate, roomId);
		else if (roomId.startsWith('sunday:')) a = sundayRoom(v, await crewFacts(db, roomId, now));
		else if (roomId.startsWith('ask:')) a = askRoom(v, roomId, row);
		else if (roomId.startsWith('hub:')) a = hubRoom(v, roomId, gate);
		else if (roomId.startsWith('job:'))
			a = jobRoom(v, roomId, gate, gate.hub ? await jobWordsOf(db, v.rota) : {});
		else if (roomId.startsWith('first:'))
			a = firstRoom(v, gate.hub ? await firstFacts(db, roomId, now) : null, gate);
		else if (isDmRoomId(roomId)) {
			if (!dmViewer(v, gate)) return no('forbidden');
			const members = (await dmMembers(db, [roomId])).get(roomId) ?? [];
			const minors = await chatMinorsNow(db);
			const minorOther = members.some((p) => p !== v.key && minors.has(minorKey(p)));
			a = dmRoom(v, roomId, row, members, gate, minorOther);
		} else if (row?.kind === 'custom') a = customRoom(v, roomId, row, gate);
		else return no('missing');
	}
	// A stored topic wins; with none, a ready-made room shows its default (defaultTopic).
	if (a.ok && a.kind !== 'dm') {
		const topic = row?.topic || defaultTopic(roomId);
		if (topic) a = { ...a, topic };
	}
	if (a.ok) a = withRules(a, await rulesOf(db, roomId));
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
	/** An "Ask the leaders" thread: the viewer's own, or (for leaders) one still waiting on a reply. */
	ask?: { mine: boolean; waiting: boolean; who: string };
	/** Build C: the rail category of a room that makes itself (info, projects, jobs...). */
	category?: string;
	/** This person pinned it to the top of their own rail. */
	pinned?: boolean;
	/** Unread messages that name this person (a part of `unread`, never more). */
	mentions?: number;
	/** The person's own mute: an ISO time or 'forever'. Only sent while it still holds. */
	muteUntil?: string;
	/** This person has unsent words saved for the room (their own draft; never shown to anyone else). */
	draft?: boolean;
}

export interface RoomList {
	rooms: RoomSummary[];
	/** May open "Ask the leaders" (anyone in chat who is not a leader: leaders get the inbox). */
	mayAsk: boolean;
	/** Where this person may make a room: team ids, and 'everyone' for an Everyone room. */
	mayCreate: (TeamId | 'everyone')[];
	youthOn: boolean;
	/** Direct messages, newest first; null when this person has none at all (switch off, a minor). */
	dms: DmSummary[] | null;
}

/** One direct message in the rail. `others` are person keys: the route swaps them for opaque ids. */
export interface DmSummary {
	id: string;
	label: string;
	group: boolean;
	unread: number;
	lastAt: string | null;
	/** The newest shown message as a short line ("You: ..." for your own); '' before the first. */
	preview: string;
	/** SERVER SIDE ONLY: the other members' person keys. */
	others: string[];
	/** This person pinned it to the top of their own list. */
	pinned?: boolean;
	/** This person hid it and nothing has been said in it since: off their list, never left. */
	hidden?: boolean;
	/** The person's own mute: an ISO time or 'forever'. Only sent while it still holds. */
	muteUntil?: string;
	/** This person has unsent words saved for it. */
	draft?: boolean;
}

/** Unread messages that name this person, per room (a part of the unread count). */
async function mentionsIn(
	db: D1Database,
	v: ChatViewer,
	roomIds: string[]
): Promise<Map<string, number>> {
	const out = new Map<string, number>();
	if (!roomIds.length || !v.key) return out;
	const { results } = await db
		.prepare(
			`SELECT m.room_id AS room, COUNT(*) AS n
			 FROM chat_mentions x
			 JOIN chat_messages m ON m.id = x.message_id
			 LEFT JOIN chat_reads r ON r.room_id = m.room_id AND r.person = x.person
			 WHERE x.person = ?1 AND m.room_id IN (SELECT value FROM json_each(?2))
			   AND m.id > COALESCE(r.last_id, 0) AND m.author != ?1 AND m.reply_to IS NULL
			   AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 GROUP BY m.room_id`
		)
		.bind(v.key, JSON.stringify(roomIds))
		.all<{ room: string; n: number }>();
	for (const r of results) out.set(r.room, Number(r.n) || 0);
	return out;
}

/** The rooms where this person has unsent words saved (their own drafts only). */
async function draftRooms(db: D1Database, v: ChatViewer): Promise<Set<string>> {
	if (!v.key) return new Set();
	const { results } = await db
		.prepare(`SELECT room_id FROM chat_drafts WHERE person = ? AND body != ''`)
		.bind(v.key)
		.all<{ room_id: string }>();
	return new Set(results.map((r) => r.room_id));
}

/** The newest shown message of each direct message, as one short line. */
async function dmPreviews(db: D1Database, v: ChatViewer, ids: string[]) {
	const { results } = await db
		.prepare(
			`SELECT m.room_id, m.author, m.body,
			        EXISTS (SELECT 1 FROM chat_pictures p WHERE p.message_id = m.id) AS pic
			 FROM chat_messages m
			 WHERE m.id IN (SELECT MAX(id) FROM chat_messages
			                WHERE room_id IN (SELECT value FROM json_each(?))
			                  AND taken_down_at IS NULL AND hidden_at IS NULL
			                GROUP BY room_id)`
		)
		.bind(JSON.stringify(ids))
		.all<{ room_id: string; author: string; body: string; pic: number }>();
	return new Map(
		results.map((m) => {
			const words = snippetOf(m.body, 80) || (m.pic ? 'A picture' : '');
			const who = m.author === v.key ? 'You' : firstNameOf(m.author);
			return [m.room_id, words ? `${who}: ${words}` : ''];
		})
	);
}

/** This person's direct messages (live membership only), newest first. */
async function listDms(db: D1Database, v: ChatViewer, counted = true): Promise<DmSummary[]> {
	const { results } = await db
		.prepare(
			`SELECT r.id, r.title, r.dm_key, r.created_at FROM chat_rooms r
			 JOIN chat_dm_members me ON me.room_id = r.id AND me.person = ? AND me.left_at IS NULL
			 WHERE r.kind = 'dm' AND r.archived_at IS NULL`
		)
		.bind(v.key)
		.all<{ id: string; title: string; dm_key: string | null; created_at: string }>();
	if (!results.length) return [];
	const ids = results.map((r) => r.id);
	const [members, counts, previews, places] = await Promise.all([
		dmMembers(db, ids),
		counted ? unreadIn(db, v, ids) : (new Map() as Awaited<ReturnType<typeof unreadIn>>),
		counted ? dmPreviews(db, v, ids) : (new Map() as Awaited<ReturnType<typeof dmPreviews>>),
		roomPlacesFor(db, v)
	]);
	return results
		.map((r) => {
			const others = (members.get(r.id) ?? []).filter((p) => p !== v.key);
			return {
				id: r.id,
				label: r.title || dmNameOf(others.map(firstNameOf)),
				group: !r.dm_key,
				unread: counts.get(r.id)?.n ?? 0,
				lastAt: counts.get(r.id)?.last ?? r.created_at,
				preview: previews.get(r.id) ?? '',
				others,
				...(places.get(r.id)?.pinned ? { pinned: true } : {}),
				...(isHidden(places.get(r.id), counts.get(r.id)?.top) ? { hidden: true } : {})
			};
		})
		.sort(
			(a, b) =>
				Number(!!b.pinned) - Number(!!a.pinned) || (b.lastAt ?? '').localeCompare(a.lastAt ?? '')
		);
}

/**
 * Every room this person can open, each checked by `accessForRoom`, with neutral unread counts.
 * Null when chat is not open to them at all (the switch off, a minor while chatMinors is off).
 */
export async function listRooms(
	db: D1Database,
	v: ChatViewer,
	now = new Date(),
	/** Kinds of room that appear by themselves and are left off the list (`SHELVED_ROOMS`). */
	shelf: readonly AutoRoom[] = SHELVED_ROOMS,
	/**
	 * `counted: false` for a caller that only needs WHICH rooms are open to this person (For you reads
	 * the unread messages themselves): the same doors, without the unread counts and the previews,
	 * which wait for the room ids. Every count in the answer is then 0.
	 */
	{ counted = true }: { counted?: boolean } = {}
): Promise<RoomList | null> {
	const gateP = entry(db, v);
	// Nobody without chat pays for the reads below; everyone else starts them beside the gate.
	if (!v.key || !can(v.roles, 'chat.read')) {
		await gateP;
		return null;
	}
	// The reads that need nothing from each other start together (docs/PERFORMANCE.md "Home page,
	// 2026-12-10"): the made rooms, the asks, this person's direct messages and where they placed
	// each room. Only the unread counts wait, for the ids of the rooms the doors let in. They also
	// start beside the gate (2026-12-20), which still decides first whether any of them is used.
	const customP = db
		.prepare(
			`SELECT id, kind, team, title, archived_at FROM chat_rooms
			 WHERE kind = 'custom' AND archived_at IS NULL ORDER BY sort, title COLLATE NOCASE`
		)
		.all<RoomRow & { id: string }>();
	const asksP = askRooms(db, v);
	const placesP = roomPlacesFor(db, v);
	// The rail's marks (parity package 3): the person's own mutes and drafts. Both are theirs alone.
	const prefsP = roomPrefsFor(db, v).catch(() => ({}) as Record<string, RoomPref>);
	const draftsP = draftRooms(db, v).catch(() => new Set<string>());
	for (const p of [customP, asksP, placesP, prefsP, draftsP]) p.catch(() => {});
	const gate = await gateP;
	if (typeof gate === 'string') return null;
	const dmsP = dmViewer(v, gate) ? listDms(db, v, counted) : Promise.resolve(null);
	// What the rooms that appear by themselves are made from, each only when that kind is listed.
	const today = todayIso(now);
	const made = gate.hub && !shelf.includes('made');
	const crewsP = shelf.includes('sunday') ? [] : crewRoomsNow(db, now);
	const madeP = made ? Promise.all([jobWordsOf(db, v.rota), firstRooms(db, today)]) : null;
	const eventsP = gate.hub && !shelf.includes('event') ? upcomingEvents(db, today) : null;
	// A promise nobody awaits (an earlier step threw) must not be an unhandled rejection.
	for (const p of [dmsP, crewsP, madeP, eventsP]) if (p instanceof Promise) p.catch(() => {});
	// This Sunday's crew rooms first: each one's own door decides (crew or leader, its phase).
	const crews: OkAccess[] = [];
	for (const f of await crewsP) {
		const a = sundayRoom(v, f);
		if (a.ok) crews.push(a);
	}
	const { results: custom } = await customP;
	const ids = [
		...ROOM_TEAMS.map((t) => teamRoomId(t)),
		...LEADERS_ROOMS,
		...custom.map((r) => r.id)
	];
	const shown: OkAccess[] = [];
	for (const id of ids) {
		const row = custom.find((r) => r.id === id);
		const a = id.startsWith('team:')
			? teamRoom(v, id, id.slice(5) as TeamId, gate)
			: leadersRoomTeam(id)
				? leadersRoom(v, gate, id)
				: row
					? customRoom(v, id, row, gate)
					: no('missing');
		if (a.ok) shown.push(a);
	}
	shown.unshift(...crews);
	const labels = new Map<string, string>();
	if (madeP) {
		const [words, firsts] = await madeP;
		for (const d of HUB_ROOMS) {
			const a = hubRoom(v, hubRoomId(d.slug), gate);
			if (a.ok) shown.push(a);
		}
		for (const j of JOB_ROOMS) {
			const a = jobRoom(v, jobRoomId(j.key), gate, words);
			if (a.ok) shown.push(a);
		}
		for (const f of firsts) {
			const a = firstRoom(v, f, gate);
			if (a.ok) shown.push(a);
		}
	}
	if (eventsP) {
		// One room per published event the person may read (its thread), never a draft.
		const coming = await eventsP;
		const jobs = await eventRoleJobs(
			db,
			coming.map((e) => e.id)
		);
		for (const e of coming) {
			const team = e.team as Parameters<typeof mayReadEventThread>[1]['team'];
			const roles = jobs.get(e.id) ?? [];
			if (!mayReadEventThread(v.roles, { team, draft: false, roles }, gate.youthOn)) continue;
			const id = threadRoomId('event', e.id);
			labels.set(id, e.title.slice(0, 40));
			shown.push({
				...grant(v, { id, kind: 'thread', subject: { kind: 'event', id: e.id } }, true),
				made: { category: 'projects', forum: false, rules: [], sem: 'chat-room-event' }
			});
		}
	}
	// Ask the leaders: a leader sees every ask (waiting ones first); anyone else only their own.
	const asks = await asksP;
	const waiting = new Map(asks.map((r) => [r.id, r.waiting]));
	for (const r of asks) {
		const a = askRoom(v, r.id, { kind: 'ask', created_by: r.created_by });
		if (a.ok) shown.push(a);
	}
	const shownIds = counted ? shown.map((a) => a.roomId) : [];
	const [counts, mentions] = await Promise.all([
		unreadIn(db, v, shownIds),
		mentionsIn(db, v, shownIds)
	]);
	const mine = new Set<string>(
		// A team the person is in or leads (an admin leads every team) is their own category, never
		// "Other teams": that is only for rooms they read by oversight (2026-12-12).
		ROOM_TEAMS.filter(
			(t) =>
				(v.roles as readonly string[]).some((r) => r.startsWith(`${t}:`)) ||
				(t === 'youth' ? (v.roles as readonly string[]).includes('admin') : mayLead(v.roles, t))
		)
	);
	const mayCreate: RoomList['mayCreate'] = ROOM_TEAMS.filter(
		(t) => (t !== 'youth' || gate.youthOn) && mayManageRoom(v.roles, t)
	);
	if (mayManageRoom(v.roles, null)) mayCreate.push('everyone');
	const [dms, places, prefs, drafts] = await Promise.all([dmsP, placesP, prefsP, draftsP]);
	const holding = (id: string) => {
		const until = prefs[id]?.muteUntil;
		return until && muted(until, now) ? { muteUntil: until } : {};
	};
	return {
		dms:
			dms?.map((d) => ({
				...d,
				...holding(d.id),
				...(drafts.has(d.id) ? { draft: true } : {})
			})) ?? null,
		youthOn: gate.youthOn,
		mayCreate,
		mayAsk: !isAskLeader(v.roles),
		rooms: shown.map((a) => ({
			id: a.roomId,
			kind: a.kind,
			team: a.team,
			label: labels.get(a.roomId) ?? roomLabel(a),
			unread: counts.get(a.roomId)?.n ?? 0,
			...(mentions.get(a.roomId) ? { mentions: mentions.get(a.roomId) } : {}),
			...holding(a.roomId),
			...(drafts.has(a.roomId) ? { draft: true } : {}),
			...(a.made ? { category: a.made.category } : {}),
			lastAt: counts.get(a.roomId)?.last ?? null,
			overseen: !!a.team && !mine.has(a.team),
			...(places.get(a.roomId)?.pinned ? { pinned: true } : {}),
			...(a.crew
				? {
						sunday: {
							service: a.crew.service,
							date: a.crew.date,
							time: a.crew.time,
							phase: a.crew.phase
						}
					}
				: {}),
			...(a.ask
				? {
						ask: {
							mine: a.ask.mine,
							waiting: waiting.get(a.roomId) ?? false,
							who: a.ask.asker
						}
					}
				: {})
		}))
	};
}

interface AskRow {
	id: string;
	created_by: string;
	/** The newest shown message anywhere in the thread is the asker's: no leader has answered it. */
	waiting: boolean;
	last: string | null;
}

/**
 * The ask threads this person may see in the rail: a leader every open one (waiting first, then
 * the newest, at most MAX_ASKS_LISTED), anyone else their own. One query. Never throws to a caller
 * that lists rooms: a failure lists none.
 */
async function askRooms(db: D1Database, v: ChatViewer): Promise<AskRow[]> {
	const leader = isAskLeader(v.roles);
	const { results } = await db
		.prepare(
			`SELECT r.id, r.created_by,
			        (SELECT m.author FROM chat_messages m WHERE m.room_id = r.id
			           AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			         ORDER BY m.id DESC LIMIT 1) AS last_author,
			        (SELECT MAX(m.at) FROM chat_messages m WHERE m.room_id = r.id
			           AND m.taken_down_at IS NULL AND m.hidden_at IS NULL) AS last
			 FROM chat_rooms r
			 WHERE r.kind = 'ask' AND r.archived_at IS NULL AND (?1 = 1 OR r.created_by = ?2)`
		)
		.bind(leader ? 1 : 0, v.key)
		.all<{ id: string; created_by: string; last_author: string | null; last: string | null }>();
	const rows = results.map((r) => ({
		id: r.id,
		created_by: r.created_by,
		waiting: !!r.last_author && r.last_author === r.created_by,
		last: r.last
	}));
	rows.sort(
		(a, b) => Number(b.waiting) - Number(a.waiting) || (b.last ?? '').localeCompare(a.last ?? '')
	);
	return rows.slice(0, MAX_ASKS_LISTED);
}

/** The viewer's own ask thread, if they have started one. Read only. */
export async function findAskRoom(db: D1Database, v: ChatViewer): Promise<string | null> {
	if (!v.key || isAskLeader(v.roles)) return null;
	const r = await db
		.prepare(`SELECT id FROM chat_rooms WHERE kind = 'ask' AND created_by = ?`)
		.bind(v.key)
		.first<{ id: string }>();
	return r?.id ?? null;
}

/**
 * Start (or find) the viewer's "Ask the leaders" thread. A POST only, never a page load: one row
 * per asker (a unique index), an opaque id that names nobody. Null when chat is closed to them or
 * they are a leader (leaders read every ask instead).
 */
export async function openAskRoom(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<string | null> {
	if (typeof (await entry(db, v)) === 'string' || isAskLeader(v.roles)) return null;
	const found = await findAskRoom(db, v);
	if (found) return found;
	await db
		.prepare(
			`INSERT OR IGNORE INTO chat_rooms (id, kind, title, created_by, created_at)
			 VALUES (?, 'ask', '', ?, ?)`
		)
		.bind(`ask:${hex(6)}`, v.key, now.toISOString())
		.run();
	const id = await findAskRoom(db, v);
	if (id) await audit(db, v.key, 'chat.ask.open', { room: id });
	return id;
}

export interface AskQueueItem {
	room: string;
	/** The asker's first name: leaders only. */
	who: string;
	at: string;
}

/**
 * "Needs you": one row per ask thread whose newest message is the asker's (no leader has answered
 * yet), for leaders while chat is on. Hub only: never pushed or emailed. Never throws.
 */
export async function asksForQueue(db: D1Database, v: ChatViewer): Promise<AskQueueItem[]> {
	try {
		if (!isAskLeader(v.roles) || typeof (await entry(db, v)) === 'string') return [];
		return (await askRooms(db, v))
			.filter((r) => r.waiting)
			.map((r) => ({
				room: r.id,
				who: firstNameOf(r.created_by.startsWith('guest:') ? '' : r.created_by),
				at: r.last ?? ''
			}));
	} catch (e) {
		console.error('chat asks for the queue failed', e);
		return [];
	}
}

/** Unread messages (room level, others', still shown) and the newest time, for some rooms at once. */
async function unreadIn(
	db: D1Database,
	v: ChatViewer,
	roomIds: string[]
): Promise<Map<string, { n: number; last: string | null; top: number }>> {
	const out = new Map<string, { n: number; last: string | null; top: number }>();
	if (!roomIds.length) return out;
	const marks = roomIds.map((_, i) => `?${i + 2}`).join(', ');
	const { results } = await db
		.prepare(
			`SELECT m.room_id AS room,
			        SUM(CASE WHEN m.id > COALESCE(r.last_id, 0) AND m.author != ?1 THEN 1 ELSE 0 END) AS n,
			        MAX(m.at) AS last, MAX(m.id) AS top
			 FROM chat_messages m
			 LEFT JOIN chat_reads r ON r.room_id = m.room_id AND r.person = ?1
			 WHERE m.room_id IN (${marks}) AND m.reply_to IS NULL
			   AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 GROUP BY m.room_id`
		)
		.bind(v.key, ...roomIds)
		.all<{ room: string; n: number; last: string | null; top: number | null }>();
	for (const r of results)
		out.set(r.room, { n: Number(r.n) || 0, last: r.last, top: Number(r.top) || 0 });
	return out;
}

/** The number beside Chat in the sidebar and More: unread room messages, a neutral count. */
export async function chatUnreadTotal(db: D1Database, v: ChatViewer): Promise<number | null> {
	return (await chatCounts(db, v))?.unread ?? null;
}

/**
 * Unread messages, and how many of them name this person, over every room they may open and
 * have not muted or set to Nothing. The tab's favicon mark reads the second number.
 */
export async function chatCounts(
	db: D1Database,
	v: ChatViewer
): Promise<{ unread: number; mentions: number } | null> {
	try {
		const list = await listRooms(db, v);
		if (!list) return null;
		// A muted room, or one set to Nothing, does not count (the person asked not to be told).
		const [prefs, rp] = await Promise.all([chatPrefsOf(db, v.key), roomPrefsFor(db, v)]);
		const counts = (id: string, dm: boolean) => {
			const p = rp[id];
			return !muted(p?.muteUntil) && levelFor(prefs, p, dm) !== 'nothing';
		};
		const rooms = list.rooms.filter((r) => counts(r.id, false));
		const dms = (list.dms ?? []).filter((r) => counts(r.id, true));
		return {
			unread: rooms.reduce((n, r) => n + r.unread, 0) + dms.reduce((n, r) => n + r.unread, 0),
			// A message in a direct message is always meant for the person, so it counts here too.
			mentions:
				rooms.reduce((n, r) => n + (r.mentions ?? 0), 0) + dms.reduce((n, r) => n + r.unread, 0)
		};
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
	/** There are earlier messages than the first one here (scroll up for more). */
	older?: boolean;
	/** There are later messages than the last one here (a page around an old message). */
	newer?: boolean;
	/** One reply thread only: does the viewer follow it (started it, replied, or chose to)? */
	following?: boolean;
}

const ROW_COLS = `id, author, body, at, taken_down_at, hidden_at, reply_to, pinned_at, ref_id, edited_at, fwd`;

/** What a message may carry about its writer: an opaque id and a chip (chat-people.ts makes them). */
export interface MessagePerson {
	pid: string;
	chip?: string;
}

/** Add the writer's opaque id and chip when the route passed them. Never the person key. */
function withPerson(
	m: ChatMessage,
	author: string,
	people: ReadonlyMap<string, MessagePerson> | undefined
): ChatMessage {
	const p = people?.get(author);
	if (!p) return m;
	return { ...m, pid: p.pid, ...(p.chip ? { chip: p.chip } : {}) };
}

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
	opts: {
		root?: number;
		people?: ReadonlyMap<string, MessagePerson>;
		fromDay?: string;
		/** History: up to HISTORY_PAGE messages just before this id, oldest first. */
		before?: number;
		/** Up to HISTORY_PAGE messages just after this id, oldest first (paging down from an old spot). */
		next?: number;
		/** The page around one message: AROUND_SPAN either side, or nothing if it is not in this room. */
		around?: number;
	} = {}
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
	// "Jump to date" (build E): the first page of messages from the start of a church day, oldest
	// first, instead of the latest page. Same room, same door; the day is a checked calendar day.
	const from = opts.fromDay && !root ? churchTimeToUtc(opts.fromDay, '00:00') : null;
	const pick = (n: unknown) => (Number.isSafeInteger(n) && (n as number) > 0 ? (n as number) : 0);
	const before = root ? 0 : pick(opts.before);
	const next = root ? 0 : pick(opts.next);
	const around = root ? 0 : pick(opts.around);
	let sql: string;
	let binds: (string | number)[];
	if (before) {
		sql = `SELECT ${ROW_COLS} FROM (
			   SELECT ${ROW_COLS} FROM chat_messages WHERE ${where} AND id < ?2 ORDER BY id DESC LIMIT ?3
			 ) ORDER BY id`;
		binds = [a.roomId, before, HISTORY_PAGE, root];
	} else if (next) {
		sql = `SELECT ${ROW_COLS} FROM chat_messages WHERE ${where} AND id > ?2 ORDER BY id ASC LIMIT ?3`;
		binds = [a.roomId, next, HISTORY_PAGE, root];
	} else if (around) {
		// Nothing at all unless the message is in this room (the same door, the same checks).
		sql = `SELECT ${ROW_COLS} FROM chat_messages
			   WHERE ${where} AND EXISTS (SELECT 1 FROM chat_messages t WHERE t.id = ?2 AND t.room_id = ?1)
			     AND id >= COALESCE((SELECT MIN(id) FROM (
			       SELECT id FROM chat_messages WHERE ${where} AND id <= ?2 ORDER BY id DESC LIMIT ?3
			     )), 0)
			     AND id <= COALESCE((SELECT MAX(id) FROM (
			       SELECT id FROM chat_messages WHERE ${where} AND id >= ?2 ORDER BY id ASC LIMIT ?3
			     )), 0)
			   ORDER BY id`;
		binds = [a.roomId, around, AROUND_SPAN + 1, root];
	} else if (from) {
		sql = `SELECT ${ROW_COLS} FROM (
			   SELECT ${ROW_COLS} FROM chat_messages
			   WHERE ${where} AND id > ?2 AND at >= ?5 ORDER BY id ASC LIMIT ?3
			 ) ORDER BY id`;
		binds = [a.roomId, afterId, PAGE_SIZE, root, from.toISOString()];
	} else {
		sql = `SELECT ${ROW_COLS} FROM (
			   SELECT ${ROW_COLS} FROM chat_messages
			   WHERE ${where} AND id > ?2 AND ?5 = '' ORDER BY id DESC LIMIT ?3
			 ) ORDER BY id`;
		binds = [a.roomId, afterId, PAGE_SIZE, root, ''];
	}
	const { results } = await db
		.prepare(sql)
		.bind(...binds)
		.all<MessageRow>();
	// Is there more either side of this page? (Only the room's own list pages; a thread is short.)
	let older = false;
	let newer = false;
	if (!root && results.length) {
		const edge = await db
			.prepare(
				`SELECT
				   EXISTS (SELECT 1 FROM chat_messages WHERE ${where} AND id < ?2) AS o,
				   EXISTS (SELECT 1 FROM chat_messages WHERE ${where} AND id > ?3) AS n`
			)
			.bind(a.roomId, results[0].id, results[results.length - 1].id, 0)
			.first<{ o: number; n: number }>();
		older = !!edge?.o;
		newer = !!edge?.n;
	}
	const read = await db
		.prepare(`SELECT last_id FROM chat_reads WHERE room_id = ? AND person = ?`)
		.bind(a.roomId, v.key)
		.first<{ last_id: number }>();
	const marker = read?.last_id ?? 0;
	const viewer = { key: v.key, oversee: a.oversee };
	const messages = results.map((m) =>
		withPerson(viewMessage(m, viewer, firstNameOf), m.author, opts.people)
	);
	await decorate(db, v, messages, a.kind !== 'thread' && !root, opts.people);
	await withPictures(db, messages, a.oversee);
	await withExtras(db, v, a, messages);
	await withRefs(db, a, results, messages);
	await withHubLines(db, messages);
	if (a.made?.forum) await withForum(db, v, a, results, messages);
	const following = root ? await followState(db, v, root) : undefined;
	return {
		messages,
		rev: room.rev,
		readUpTo: marker,
		older,
		newer,
		...(following === undefined ? {} : { following }),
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
	withReplies: boolean,
	people?: ReadonlyMap<string, MessagePerson>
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
	// Parent footers: the newest three repliers' faces, and whether the viewer follows the thread.
	const repliers = new Map<number, { author: string; mid: number }[]>();
	const follows = new Map<number, boolean>();
	const withThreads = withReplies ? ids.filter((id) => (replies.get(id)?.n ?? 0) > 0) : [];
	if (withThreads.length) {
		const tm = withThreads.map(() => '?').join(', ');
		const [rp, fl] = await Promise.all([
			db
				.prepare(
					`SELECT reply_to AS id, author, MAX(id) AS mid FROM chat_messages
					 WHERE reply_to IN (${tm}) AND taken_down_at IS NULL AND hidden_at IS NULL
					 GROUP BY reply_to, author ORDER BY mid DESC`
				)
				.bind(...withThreads)
				.all<{ id: number; author: string; mid: number }>(),
			db
				.prepare(
					`SELECT root_id, following FROM chat_thread_follows WHERE person = ? AND root_id IN (${tm})`
				)
				.bind(v.key, ...withThreads)
				.all<{ root_id: number; following: number }>()
		]);
		for (const r of rp.results) {
			const list = repliers.get(r.id) ?? [];
			list.push({ author: r.author, mid: r.mid });
			repliers.set(r.id, list);
		}
		for (const f of fl.results) follows.set(f.root_id, !!f.following);
	}
	for (const m of messages) {
		m.reactions = byMessage.get(m.id) ?? [];
		if (withReplies) {
			m.replies = replies.get(m.id)?.n ?? 0;
			m.lastReplyAt = replies.get(m.id)?.last ?? null;
			const rs = repliers.get(m.id);
			if (rs) {
				m.repliers = rs.slice(0, 3).map((r) => ({
					name: firstNameOf(r.author),
					...(people?.get(r.author)?.pid ? { pid: people.get(r.author)!.pid } : {})
				}));
				m.following = follows.get(m.id) ?? (m.mine || rs.some((r) => r.author === v.key));
			}
		}
	}
}

/** A hub line's link and kind (build C), from `chat_hub_lines`. One query. */
async function withHubLines(db: D1Database, messages: ChatMessage[]): Promise<void> {
	const ids = messages.filter((m) => m.bot).map((m) => m.id);
	if (!ids.length) return;
	const { results } = await db
		.prepare(
			`SELECT message_id, href, kind FROM chat_hub_lines
			 WHERE message_id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(ids))
		.all<{ message_id: number; href: string; kind: string }>();
	const by = new Map(results.map((r) => [r.message_id, r]));
	for (const m of messages)
		if (m.bot) m.bot = { href: by.get(m.id)?.href ?? '', kind: by.get(m.id)?.kind ?? '' };
}

/** help-desk (build C): each root question's tag and Answered mark. The asker or a leader marks it. */
async function withForum(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	rows: MessageRow[],
	messages: ChatMessage[]
): Promise<void> {
	const roots = rows.filter((r) => !r.reply_to && r.author !== HUB_AUTHOR);
	if (!roots.length) return;
	const { results } = await db
		.prepare(
			`SELECT message_id, tag, answered_at FROM chat_forum
			 WHERE message_id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(roots.map((r) => r.id)))
		.all<{ message_id: number; tag: string; answered_at: string | null }>();
	const by = new Map(results.map((r) => [r.message_id, r]));
	const leader = a.oversee || a.moderate;
	for (const m of messages) {
		const row = roots.find((r) => r.id === m.id);
		if (!row || m.state !== 'shown') continue;
		const f = by.get(m.id);
		m.forum = {
			tag: f && FORUM_TAGS.includes(f.tag) ? f.tag : '',
			answered: !!f?.answered_at,
			mayMark: leader || row.author === v.key
		};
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

/**
 * "Mark unread from here": the person's read marker goes back to just before this message, so it
 * and everything after it count as unread again (an exact set, unlike `markRead`, which never goes
 * back). The message must be one of this room's own; the person's own marker is the only thing written.
 */
export async function markUnreadFrom(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	now = new Date()
): Promise<boolean> {
	if (!Number.isSafeInteger(messageId) || messageId <= 0) return false;
	const m = await db
		.prepare(`SELECT id FROM chat_messages WHERE id = ? AND room_id = ?`)
		.bind(messageId, a.roomId)
		.first<{ id: number }>();
	if (!m) return false;
	await db
		.prepare(
			`INSERT INTO chat_reads (room_id, person, last_id, at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (room_id, person) DO UPDATE SET last_id = ?3, at = ?4`
		)
		.bind(a.roomId, v.key, messageId - 1, now.toISOString())
		.run();
	return true;
}

/** A room's pinned messages, newest pin first. Only shown ones: a taken-down pin drops off. */
export async function listPins(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	people?: ReadonlyMap<string, MessagePerson>
): Promise<ChatMessage[]> {
	const { results } = await db
		.prepare(
			`SELECT ${ROW_COLS} FROM chat_messages
			 WHERE room_id = ? AND pinned_at IS NOT NULL AND taken_down_at IS NULL AND hidden_at IS NULL
			 ORDER BY pinned_at DESC LIMIT ?`
		)
		.bind(a.roomId, MAX_PINS)
		.all<MessageRow>();
	const pins = results.map((m) =>
		withPerson(viewMessage(m, { key: v.key, oversee: a.oversee }, firstNameOf), m.author, people)
	);
	await withPictures(db, pins, a.oversee);
	await withExtras(db, v, a, pins);
	return pins;
}

/**
 * Each message's picture, in one query. The team gets a picture only on a shown message; a
 * taken-down or hidden one keeps its picture for leaders (`chat.oversee`) only, as its words.
 */
async function withPictures(
	db: D1Database,
	messages: ChatMessage[],
	oversee: boolean
): Promise<void> {
	const ids = messages.filter((m) => m.state === 'shown' || oversee).map((m) => m.id);
	if (!ids.length) return;
	const { results } = await db
		.prepare(
			`SELECT id, message_id, width, height, media_id, alt, spoiler FROM chat_pictures
			 WHERE message_id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(ids))
		.all<{
			id: string;
			message_id: number;
			width: number;
			height: number;
			media_id: string | null;
			alt: string;
			spoiler: number;
		}>();
	const byMessage = new Map(results.map((r) => [r.message_id, r]));
	for (const m of messages) {
		const p = byMessage.get(m.id);
		m.picture =
			p && (m.state === 'shown' || oversee)
				? {
						id: p.id,
						url: pictureUrl(p.id),
						width: p.width,
						height: p.height,
						alt: p.alt || pictureAlt(m.body, m.who),
						...(p.spoiler ? { spoiler: true } : {}),
						...(oversee ? { moved: !!p.media_id } : {})
					}
				: null;
	}
}

/**
 * The reply line on inline replies (build A1): the answered message's first name and first words,
 * or "Picture". Only a message in the same room; a taken-down or hidden one says so and shows no
 * words to anyone (leaders read the record on the message itself). One query for the page.
 */
async function withRefs(
	db: D1Database,
	a: OkAccess,
	rows: MessageRow[],
	messages: ChatMessage[]
): Promise<void> {
	const refOf = new Map(rows.filter((r) => r.ref_id).map((r) => [r.id, Number(r.ref_id)]));
	if (!refOf.size) return;
	const { results } = await db
		.prepare(
			`SELECT m.id, m.author, m.body, m.taken_down_at, m.hidden_at,
			        EXISTS (SELECT 1 FROM chat_pictures p WHERE p.message_id = m.id) AS pic
			 FROM chat_messages m WHERE m.room_id = ? AND m.id IN (SELECT value FROM json_each(?))`
		)
		.bind(a.roomId, JSON.stringify([...new Set(refOf.values())]))
		.all<{
			id: number;
			author: string;
			body: string;
			taken_down_at: string | null;
			hidden_at: string | null;
			pic: number;
		}>();
	const byId = new Map(results.map((r) => [r.id, r]));
	for (const m of messages) {
		const id = refOf.get(m.id);
		const r = id ? byId.get(id) : undefined;
		if (!id || !r || m.state !== 'shown') continue;
		const gone = !!(r.taken_down_at || r.hidden_at);
		m.ref = {
			id,
			who: firstNameOf(r.author),
			words: gone ? '' : snippetOf(plainWords(r.body), 80),
			picture: !gone && !!r.pic,
			gone
		};
	}
}

// ---------- writing ----------

export type PostOutcome =
	| {
			ok: true;
			id: number;
			rev: number;
			mentioned: number;
			/** An https link to fetch a card for, after the answer (`storePreview` in waitUntil). */
			previewUrl?: string;
	  }
	| { ok: false; reason: BodyProblem | 'rate' | 'closed' | 'gone' }
	| { ok: false; reason: 'slow'; seconds: number }
	| { ok: false; reason: 'picture'; problem: PictureProblem }
	| { ok: false; reason: 'files'; problem: FileProblem }
	| { ok: false; reason: 'poll'; problem: PollProblem }
	| { ok: false; reason: 'card' };

/** The calm words for a refused post, whichever part refused it. */
export function postRefusalWords(r: Extract<PostOutcome, { ok: false }>): string {
	switch (r.reason) {
		case 'picture':
			return PICTURE_WORDS[r.problem];
		case 'files':
			return FILE_WORDS[r.problem];
		case 'poll':
			return POLL_WORDS[r.problem];
		case 'card':
			return CARD_WORDS.missing;
		case 'slow':
			return `Slow mode is on here: one message every ${slowWords(r.seconds)}.`;
		case 'rate':
		case 'closed':
		case 'gone':
			return POST_WORDS[r.reason];
		default:
			return BODY_WORDS[r.reason];
	}
}

/** A picture on its way into a room: the bytes as sent, and where they go. */
export interface PictureInput {
	bytes: Uint8Array;
	bucket: R2Bucket;
	/** The writer's own alt text (plain words, never AI). */
	alt?: unknown;
	/** "Tap to show": the picture starts covered. */
	spoiler?: boolean;
}

/**
 * May this person attach pictures at all? A young person whose "team area" photo answer is no
 * gets no picture button (and the server refuses), so nothing in a room shows who is under 18.
 */
export async function mayPostPictures(db: D1Database, v: ChatViewer): Promise<boolean> {
	if (!v.key || !can(v.roles, 'chat.post')) return false;
	if (!v.rota) return true;
	const minor = (await chatMinorsNow(db)).get(minorKey(v.rota));
	return teamPhotoAllowed(minor && { team: minor.consent.team.value });
}

/** Check one picture: its real type from its bytes, its size, and that its size can be read. */
function checkPicture(
	bytes: Uint8Array
):
	| { ok: true; mime: (typeof PICTURE_MIMES)[number]; width: number; height: number }
	| { ok: false; problem: PictureProblem } {
	if (!bytes.length) return { ok: false, problem: 'unread' };
	if (bytes.length > MAX_PICTURE_BYTES) return { ok: false, problem: 'big' };
	const mime = sniff(bytes);
	if (!mime || !(PICTURE_MIMES as readonly string[]).includes(mime))
		return { ok: false, problem: 'type' };
	const size = imageSize(mime, bytes);
	if (!size || !size.width || !size.height) return { ok: false, problem: 'unread' };
	return { ok: true, mime: mime as (typeof PICTURE_MIMES)[number], ...size };
}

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
	opts: {
		replyTo?: unknown;
		adminEmails?: string;
		picture?: PictureInput;
		/** An inline reply (build A1): a shown room message in the same room this one answers. */
		ref?: unknown;
		/** Build A2: ids of files this person uploaded for this room and has not sent yet. */
		files?: unknown;
		/** Build A2: a poll (its question becomes the message's words). */
		poll?: unknown;
		/** Build A2: an event or shoot card. */
		card?: unknown;
		/** The hub's own addresses: a link to one of them previews from hub data, never fetched. */
		hubOrigins?: readonly string[];
	} = {}
): Promise<PostOutcome> {
	if (!a.mayPost) return { ok: false, reason: 'closed' };
	// Files, a poll or a card (build A2) are checked before anything is written.
	let fileIds: string[] = [];
	if (opts.files !== undefined && opts.files !== null) {
		const f = await pendingFiles(db, v, a, opts.files);
		if (f === 'many') return { ok: false, reason: 'files', problem: 'many' };
		if (f === 'gone') return { ok: false, reason: 'files', problem: 'unread' };
		fileIds = f;
	}
	let poll: ReturnType<typeof cleanPoll> | null = null;
	if (opts.poll !== undefined && opts.poll !== null) {
		poll = cleanPoll(opts.poll);
		if (!poll.ok) return { ok: false, reason: 'poll', problem: poll.problem };
		raw = poll.poll.question;
	}
	let card: { kind: CardKind; id: string } | null = null;
	if (opts.card !== undefined && opts.card !== null) {
		const c = opts.card as { kind?: unknown; id?: unknown };
		if (!isCardKind(c.kind) || typeof c.id !== 'string') return { ok: false, reason: 'card' };
		if (!(await cardSubject(db, v, c.kind, c.id))) return { ok: false, reason: 'card' };
		card = { kind: c.kind, id: c.id };
	}
	// A picture's words are its caption and may be empty; a message without one needs words.
	let cleaned = cleanBody(raw);
	if ((fileIds.length || card) && !cleaned.ok && cleaned.problem === 'empty')
		cleaned = { ok: true, body: '' };
	let pic: { mime: string; width: number; height: number; bytes: Uint8Array } | null = null;
	if (opts.picture) {
		if (!(await mayPostPictures(db, v))) return { ok: false, reason: 'picture', problem: 'closed' };
		const c = checkPicture(opts.picture.bytes);
		if (!c.ok) return { ok: false, reason: 'picture', problem: c.problem };
		// Location never reaches R2 (strip-location.ts; image-writes.spec.ts holds every writer to it).
		pic = { ...c, bytes: stripLocation(c.mime, opts.picture.bytes).bytes };
		if (!cleaned.ok && cleaned.problem === 'empty') cleaned = { ok: true, body: '' };
	}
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
	// An inline reply names a shown message in this same room; anything else just drops the line.
	let refId: number | null = null;
	if (opts.ref !== undefined && opts.ref !== null && opts.ref !== '' && !replyTo) {
		const r = Number(opts.ref);
		if (Number.isSafeInteger(r) && r > 0) {
			const hit = await db
				.prepare(
					`SELECT id FROM chat_messages WHERE id = ? AND room_id = ?
					   AND taken_down_at IS NULL AND hidden_at IS NULL`
				)
				.bind(r, a.roomId)
				.first<{ id: number }>();
			if (hit) refId = r;
		}
	}
	const at = now.toISOString();
	const since = new Date(now.getTime() - RATE_WINDOW_MS).toISOString();
	// Slow mode (build C): one message per person per window; leaders and room managers are exempt.
	const slow = a.rules?.slow ?? 0;
	if (slow > 0 && !a.oversee && !a.pin && !replyTo) {
		const recent = await db
			.prepare(
				`SELECT 1 AS x FROM chat_messages WHERE room_id = ? AND author = ? AND at > ? AND reply_to IS NULL LIMIT 1`
			)
			.bind(a.roomId, v.key, new Date(now.getTime() - slow * 1000).toISOString())
			.first<{ x: number }>();
		if (recent) return { ok: false, reason: 'slow', seconds: slow };
	}
	// A picture goes to R2 first under an id nobody can guess; its row joins the message in the
	// same batch (one transaction), so a reader never sees the message without its picture.
	const picId = pic ? `p_${hex(8)}` : null;
	const picKey = picId ? `chat/pictures/${picId}` : null;
	if (pic && picKey && opts.picture)
		await opts.picture.bucket.put(picKey, pic.bytes, { httpMetadata: { contentType: pic.mime } });
	const picRow =
		pic && picId
			? [
					db
						.prepare(
							`INSERT INTO chat_pictures (id, message_id, room_id, r2_key, mime, width, height, bytes, created_by, created_at, alt, spoiler)
							 SELECT ?1, m.id, m.room_id, ?2, ?3, ?4, ?5, ?6, m.author, m.at, ?10, ?11 FROM chat_messages m
							 WHERE m.room_id = ?7 AND m.author = ?8 AND m.at = ?9
							   AND NOT EXISTS (SELECT 1 FROM chat_pictures p WHERE p.message_id = m.id)
							 ORDER BY m.id DESC LIMIT 1`
						)
						.bind(
							picId,
							picKey,
							pic.mime,
							pic.width,
							pic.height,
							pic.bytes.length,
							a.roomId,
							v.key,
							at,
							cleanAlt(opts.picture?.alt),
							opts.picture?.spoiler ? 1 : 0
						)
				]
			: [];
	// Files, poll and card rows join the message in the same batch, found the same way as a
	// picture's (this author, this room, this moment), so a reader never sees half a message.
	const mine = `(SELECT id FROM chat_messages WHERE room_id = ?1 AND author = ?2 AND at = ?3 ORDER BY id DESC LIMIT 1)`;
	const extraRows = [
		...fileIds.map((fid, i) =>
			db
				.prepare(
					`UPDATE chat_files SET message_id = ${mine}, position = ?5
					 WHERE id = ?4 AND created_by = ?2 AND room_id = ?1 AND message_id IS NULL
					   AND ${mine} IS NOT NULL`
				)
				.bind(a.roomId, v.key, at, fid, i)
		),
		...(poll?.ok
			? [
					db
						.prepare(
							`INSERT INTO chat_polls (message_id, room_id, closes_at, hide_results, suggest, created_by, created_at)
							 SELECT ${mine}, ?1, ?4, ?5, ?6, ?2, ?3 WHERE ${mine} IS NOT NULL`
						)
						.bind(
							a.roomId,
							v.key,
							at,
							new Date(now.getTime() + poll.poll.hours * 3600_000).toISOString(),
							poll.poll.hideResults ? 1 : 0,
							poll.poll.suggest ? 1 : 0
						),
					...poll.poll.options.map((label) =>
						db
							.prepare(
								`INSERT INTO chat_poll_options (message_id, label, added_by, added_at)
								 SELECT ${mine}, ?4, ?2, ?3 WHERE ${mine} IS NOT NULL`
							)
							.bind(a.roomId, v.key, at, label)
					)
				]
			: []),
		...(card
			? [
					db
						.prepare(
							`INSERT INTO chat_cards (message_id, kind, subject_id)
							 SELECT ${mine}, ?4, ?5 WHERE ${mine} IS NOT NULL`
						)
						.bind(a.roomId, v.key, at, card.kind, card.id)
				]
			: [])
	];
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
				`INSERT INTO chat_messages (room_id, author, body, at, reply_to, ref_id)
				 SELECT ?1, ?2, ?3, ?4, ?7, ?8
				 WHERE (SELECT COUNT(*) FROM chat_messages WHERE author = ?2 AND at > ?5) < ?6
				   AND (SELECT archived_at FROM chat_rooms WHERE id = ?1) IS NULL`
			)
			.bind(a.roomId, v.key, cleaned.body, at, since, RATE_PER_MINUTE, replyTo, refId),
		...picRow,
		...extraRows
	]);
	if (!insert.meta?.changes) {
		// The file was never linked to a message: take it away again (nothing anyone saw).
		if (picKey && opts.picture) await opts.picture.bucket.delete(picKey).catch(() => {});
		// Either over the limit or the room was archived in the meantime: say the likelier one.
		return { ok: false, reason: 'rate' };
	}
	const id = Number(insert.meta.last_row_id);
	// A sent message clears this person's draft for the room (a thread reply leaves it alone).
	if (!replyTo)
		await db
			.prepare(`UPDATE chat_drafts SET body = '', updated_at = ? WHERE person = ? AND room_id = ?`)
			.bind(at, v.key, a.roomId)
			.run();
	const mentioned = await storeMentions(db, v, a, id, cleaned.body, at, opts.adminEmails);
	// The first link's card (build A2): a hub page is drawn from hub data, an https page is fetched
	// once by the route after the answer (`storePreview`). A poll's question is never previewed.
	const link = poll ? null : previewFor(cleaned.body, opts.hubOrigins ?? []);
	if (link)
		await db
			.prepare(
				`INSERT OR IGNORE INTO chat_message_previews (message_id, kind, url) VALUES (?, ?, ?)`
			)
			.bind(id, link.kind, link.url)
			.run();
	const room = await db
		.prepare(`UPDATE chat_rooms SET rev = rev + 1 WHERE id = ? RETURNING rev`)
		.bind(a.roomId)
		.first<{ rev: number }>();
	return {
		ok: true,
		id,
		rev: room?.rev ?? 0,
		mentioned,
		...(link?.kind === 'web' ? { previewUrl: link.url } : {})
	};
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
			// Chat leaders off the Roster (a Worship leader, keyed guest:<id>) are named by first name too.
			for (const g of await guestLeaders(db, adminEmails)) {
				if (g.key === v.key || firstNameOf(g.name).toLowerCase() !== name) continue;
				const them: ChatViewer = { key: g.key, rota: null, roles: g.roles };
				if (!(await accessForRoom(db, them, a.roomId)).ok) continue;
				const r = await db
					.prepare(
						`INSERT OR IGNORE INTO chat_mentions (message_id, person, room_id, at) VALUES (?, ?, ?, ?)`
					)
					.bind(messageId, g.key, a.roomId, at)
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
	// A quiet line in the room ("A message was pinned."), never pushed, naming nobody.
	if (pin) await pinLine(db, roomId, messageId, now);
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

// ---------- room names and topics ----------

/** The longest topic line. */
export const MAX_TOPIC = 120;

const cleanTopic = (raw: unknown): string | null => {
	const t = (typeof raw === 'string' ? raw : '')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return [...t].length > MAX_TOPIC ? null : t;
};

/**
 * Set (or clear) a room's topic line: team, custom and Leaders rooms, for the people who may
 * manage that room (leaders anywhere, a team lead in their own team). A team room with no row yet
 * gets one. Plain text, drawn as text; it never reaches a phone.
 */
export async function setRoomTopic(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	raw: unknown,
	now = new Date()
): Promise<RoomOutcome & { rev?: number }> {
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || !['team', 'custom', 'leaders'].includes(a.kind) || !mayManageRoom(v.roles, a.team))
		return { ok: false, message: 'You cannot change this room.' };
	const topic = cleanTopic(raw);
	if (topic === null) return { ok: false, message: `Keep the topic to ${MAX_TOPIC} characters.` };
	await db
		.prepare(
			`INSERT INTO chat_rooms (id, kind, title, team, created_by, created_at, topic)
			 VALUES (?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT (id) DO UPDATE SET topic = excluded.topic`
		)
		.bind(
			a.roomId,
			a.kind,
			a.kind === 'custom' ? a.title : '',
			a.team,
			v.key,
			now.toISOString(),
			topic
		)
		.run();
	await audit(db, v.key, 'chat.room.topic', { room: a.roomId });
	return { ok: true, id: a.roomId, rev: await bump(db, a.roomId) };
}

/** Rename a custom room (the people who may manage it). Team rooms keep their team's name. */
export async function renameRoom(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	raw: unknown,
	now = new Date()
): Promise<RoomOutcome & { rev?: number }> {
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || a.kind !== 'custom' || !mayManageRoom(v.roles, a.team))
		return { ok: false, message: 'You cannot rename this room.' };
	const title = cleanRoomTitle(raw);
	if (!title) return { ok: false, message: 'Give the room a name of 2 to 40 characters.' };
	await db
		.prepare(`UPDATE chat_rooms SET title = ? WHERE id = ? AND kind = 'custom'`)
		.bind(title, a.roomId)
		.run();
	await audit(db, v.key, 'chat.room.rename', { room: a.roomId });
	await renameLine(db, a.roomId, title, now);
	return { ok: true, id: a.roomId, rev: await bump(db, a.roomId) };
}

// ---------- direct messages (2026-12-05) ----------

export type DmOutcome = { ok: true; id: string } | { ok: false; message: string };
const DM_NO = 'That is not available now.';

/**
 * Who of these people this viewer could write to now, for a screen outside chat that names them (a
 * help card's "Who to grab"): the rules `openDm` checks again on the press, read once for the whole
 * list. `ask` says whether "Ask the leaders" is theirs. Where chat is shut to the viewer the answer
 * is nobody, and it never carries a reason.
 */
export async function chatReach(
	db: D1Database,
	v: ChatViewer,
	among: readonly string[]
): Promise<{ write: Set<string>; ask: boolean }> {
	const gate = await entry(db, v);
	if (typeof gate === 'string' || !can(v.roles, 'chat.post'))
		return { write: new Set(), ask: false };
	const ask = !isAskLeader(v.roles);
	const others = among.filter((p) => p && p !== v.key);
	if (!dmViewer(v, gate) || !others.length) return { write: new Set(), ask };
	const [minors, { results }] = await Promise.all([
		chatMinorsNow(db),
		db
			.prepare(
				`SELECT p.rota AS person, c.dm_from AS dm FROM people p
				 LEFT JOIN chat_prefs c ON c.person = p.rota
				 WHERE p.email <> '' AND p.rota IN (SELECT value FROM json_each(?))`
			)
			.bind(JSON.stringify(others))
			.all<{ person: string; dm: string | null }>()
	]);
	const anyone = can(v.roles, 'chat.oversee');
	const open = results.filter(
		(r) => !minors.has(minorKey(r.person)) && (anyone || r.dm !== 'leaders')
	);
	return { write: new Set(open.map((r) => r.person)), ask };
}

/**
 * Start (or reopen) a direct message with these people (Roster names the route resolved from
 * opaque keys). Adults only, whatever chatMinors says: a young person, someone chat is not open
 * to, or anyone unknown gives the same calm refusal, never a reason. A 1:1 between the same two
 * people is reused (the pair key's unique index), never made twice. At most MAX_DM_PEOPLE.
 */
export async function openDm(
	db: D1Database,
	v: ChatViewer,
	targets: readonly string[],
	adminEmails: string | undefined,
	now = new Date(),
	/** `reuse`: a group of exactly these people is opened again, never a second one started. */
	opts: { reuse?: boolean } = {}
): Promise<DmOutcome> {
	const gate = await entry(db, v);
	if (typeof gate === 'string' || !dmViewer(v, gate) || !can(v.roles, 'chat.post'))
		return { ok: false, message: DM_NO };
	const people = [...new Set(targets.map((t) => t.trim()).filter(Boolean))].filter(
		(t) => t !== v.key
	);
	if (!people.length || people.length > MAX_DM_PEOPLE - 1) return { ok: false, message: DM_NO };
	const minors = await chatMinorsNow(db);
	for (const t of people) {
		if (minors.has(minorKey(t))) return { ok: false, message: DM_NO };
		const p = await db
			.prepare(`SELECT email FROM people WHERE rota = ?`)
			.bind(t)
			.first<{ email: string }>();
		const acc = p?.email ? await accessByEmail(db, p.email, adminEmails) : null;
		if (!acc || acc.role === 'guest' || !can(acc.roles, 'chat.read'))
			return { ok: false, message: DM_NO };
		// Their own choice (Settings, Privacy and DMs): only leaders may start one with them.
		if (!can(v.roles, 'chat.oversee') && (await chatPrefsOf(db, t)).dmFrom === 'leaders')
			return { ok: false, message: DM_NO };
	}
	const at = now.toISOString();
	const all = [v.key, ...people];
	if (people.length === 1) {
		const pair = [...all].sort().join('\u0001');
		await db
			.prepare(
				`INSERT OR IGNORE INTO chat_rooms (id, kind, title, created_by, created_at, dm_key)
				 VALUES (?, 'dm', '', ?, ?, ?)`
			)
			.bind(`dm:${hex(6)}`, v.key, at, pair)
			.run();
		const r = await db
			.prepare(`SELECT id FROM chat_rooms WHERE dm_key = ?`)
			.bind(pair)
			.first<{ id: string }>();
		if (!r) return { ok: false, message: DM_NO };
		await db.batch(
			all.map((p) =>
				db
					.prepare(
						`INSERT INTO chat_dm_members (room_id, person, joined_at) VALUES (?, ?, ?)
						 ON CONFLICT (room_id, person) DO UPDATE SET left_at = NULL`
					)
					.bind(r.id, p, at)
			)
		);
		await audit(db, v.key, 'chat.dm.open', { room: r.id, people: 2 });
		return { ok: true, id: r.id };
	}
	const same = opts.reuse ? await groupOf(db, all) : null;
	if (same) return { ok: true, id: same };
	const id = `dm:${hex(6)}`;
	await db.batch([
		db
			.prepare(
				`INSERT INTO chat_rooms (id, kind, title, created_by, created_at) VALUES (?, 'dm', '', ?, ?)`
			)
			.bind(id, v.key, at),
		...all.map((p) =>
			db
				.prepare(`INSERT INTO chat_dm_members (room_id, person, joined_at) VALUES (?, ?, ?)`)
				.bind(id, p, at)
		)
	]);
	await audit(db, v.key, 'chat.dm.open', { room: id, people: all.length });
	return { ok: true, id };
}

/** The newest group conversation of exactly these people, all still in it, or null. */
async function groupOf(db: D1Database, people: readonly string[]): Promise<string | null> {
	const them = people.map((_, i) => `?${i + 2}`).join(', ');
	const r = await db
		.prepare(
			`SELECT m.room_id AS id FROM chat_dm_members m
			 JOIN chat_rooms r ON r.id = m.room_id AND r.kind = 'dm' AND r.dm_key IS NULL
			   AND r.archived_at IS NULL
			 GROUP BY m.room_id
			 HAVING COUNT(*) = ?1 AND SUM(m.left_at IS NULL AND m.person IN (${them})) = ?1
			 ORDER BY MAX(r.created_at) DESC LIMIT 1`
		)
		.bind(people.length, ...people)
		.first<{ id: string }>();
	return r?.id ?? null;
}

/** Leave a direct message: it leaves the person's list; the words stay for the others. */
export async function leaveDm(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	now = new Date()
): Promise<ChangeOutcome> {
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || a.kind !== 'dm') return { ok: false };
	const r = await db
		.prepare(
			`UPDATE chat_dm_members SET left_at = ? WHERE room_id = ? AND person = ? AND left_at IS NULL`
		)
		.bind(now.toISOString(), a.roomId, v.key)
		.run();
	if (!r.meta?.changes) return { ok: false };
	await audit(db, v.key, 'chat.dm.leave', { room: a.roomId });
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

/** Name a group conversation (any member), or clear the name to go back to first names. */
export async function renameDm(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	raw: unknown,
	now = new Date()
): Promise<RoomOutcome & { rev?: number }> {
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || a.kind !== 'dm' || !a.dm?.group)
		return { ok: false, message: 'Only a group conversation can be renamed.' };
	const blank = typeof raw === 'string' && !raw.trim();
	const title = blank ? '' : cleanRoomTitle(raw);
	if (title === null) return { ok: false, message: 'Give it a name of 2 to 40 characters.' };
	await db
		.prepare(`UPDATE chat_rooms SET title = ? WHERE id = ? AND kind = 'dm' AND dm_key IS NULL`)
		.bind(title, a.roomId)
		.run();
	await audit(db, v.key, 'chat.dm.rename', { room: a.roomId });
	return { ok: true, id: a.roomId, rev: await bump(db, a.roomId) };
}

// ---------- presence (2026-12-05) ----------

/**
 * A heartbeat from an open, visible hub tab: `seen_at` now, and `active_at` now when the tab saw
 * input lately. Only for someone chat is open to. The times never leave the server.
 */
export async function heartbeat(
	db: D1Database,
	v: ChatViewer,
	active: boolean,
	now = new Date()
): Promise<boolean> {
	if (typeof (await entry(db, v)) === 'string') return false;
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO chat_presence (person, seen_at, active_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (person) DO UPDATE SET seen_at = excluded.seen_at,
			   active_at = COALESCE(excluded.active_at, chat_presence.active_at)`
		)
		.bind(v.key, at, active ? at : null)
		.run();
	return true;
}

/** The other people in this person's live direct messages (for presence on the rail's DM rows). */
export async function dmPartners(db: D1Database, v: ChatViewer): Promise<string[]> {
	const gate = await entry(db, v);
	if (typeof gate === 'string' || !dmViewer(v, gate)) return [];
	const { results } = await db
		.prepare(
			`SELECT DISTINCT m.person FROM chat_dm_members m
			 JOIN chat_dm_members me ON me.room_id = m.room_id AND me.person = ?1 AND me.left_at IS NULL
			 WHERE m.left_at IS NULL AND m.person != ?1`
		)
		.bind(v.key)
		.all<{ person: string }>();
	return results.map((r) => r.person);
}

/** The person's own Invisible choice (shows them as offline to everyone). D1, never localStorage. */
export async function setInvisible(db: D1Database, v: ChatViewer, on: boolean): Promise<boolean> {
	if (typeof (await entry(db, v)) === 'string') return false;
	await db
		.prepare(
			`INSERT INTO chat_presence (person, invisible) VALUES (?, ?)
			 ON CONFLICT (person) DO UPDATE SET invisible = excluded.invisible`
		)
		.bind(v.key, on ? 1 : 0)
		.run();
	await audit(db, v.key, 'chat.invisible', { on });
	return true;
}

export async function isInvisible(db: D1Database, v: ChatViewer): Promise<boolean> {
	const r = await db
		.prepare(`SELECT invisible FROM chat_presence WHERE person = ?`)
		.bind(v.key)
		.first<{ invisible: number }>();
	return !!r?.invisible;
}

/**
 * Online, idle or offline for these person keys, in one query. The caller decides who may be
 * asked about (people in a room the viewer can open, their DM partners); never a time.
 */
export async function presenceFor(
	db: D1Database,
	keys: readonly string[],
	now = new Date()
): Promise<Map<string, Presence>> {
	const out = new Map<string, Presence>();
	if (!keys.length) return out;
	const { results } = await db
		.prepare(
			`SELECT person, seen_at, active_at, invisible FROM chat_presence
			 WHERE person IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify([...new Set(keys)]))
		.all<{ person: string; seen_at: string | null; active_at: string | null; invisible: number }>();
	const rows = new Map(results.map((r) => [r.person, r]));
	for (const k of keys) out.set(k, presenceOf(rows.get(k), now));
	return out;
}

// ---------- the typing indicator (chat parity, package 3) ----------

/**
 * "This person is typing in this room": the room and the moment, on their heartbeat row. Only for a
 * room the door lets them post in; the person is the viewer, never a field. Nothing is written for
 * anyone else, and the moment is never shown (the answer is first names while it is fresh).
 */
export async function setTyping(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	on: boolean,
	now = new Date()
): Promise<boolean> {
	if (!isRoomId(roomId) || !v.key) return false;
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || !a.mayPost) return false;
	await db
		.prepare(
			`INSERT INTO chat_presence (person, typing_room, typing_at) VALUES (?1, ?2, ?3)
			 ON CONFLICT (person) DO UPDATE SET typing_room = excluded.typing_room, typing_at = excluded.typing_at`
		)
		.bind(v.key, on ? a.roomId : null, on ? now.toISOString() : null)
		.run();
	return true;
}

/**
 * Who, besides the viewer, is typing in this room right now: person keys, fresh moments only. The
 * caller has already passed the room through `accessForRoom` and turns keys into first names for
 * the people the viewer may see there (and drops anyone the viewer muted).
 */
export async function typingKeys(
	db: D1Database,
	v: ChatViewer,
	roomId: string,
	now = new Date()
): Promise<string[]> {
	const { results } = await db
		.prepare(
			`SELECT person, typing_at FROM chat_presence
			 WHERE typing_room = ?1 AND person != ?2 AND typing_at IS NOT NULL AND invisible = 0`
		)
		.bind(roomId, v.key)
		.all<{ person: string; typing_at: string }>();
	return results.filter((r) => stillTyping(r.typing_at, now)).map((r) => r.person);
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
	const mentionsP = db
		.prepare(
			`SELECT m.id, m.room_id, m.author, m.body, m.at, m.reply_to, m.taken_down_at, m.hidden_at
			 FROM chat_mentions x JOIN chat_messages m ON m.id = x.message_id
			 WHERE x.person = ? AND m.at >= ? AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 ORDER BY m.id DESC LIMIT ?`
		)
		.bind(v.key, since, limit)
		.all<Row>();
	const repliesP = opts.mentionsOnly
		? Promise.resolve({ results: [] as Row[] })
		: db
				.prepare(
					`SELECT r.id, r.room_id, r.author, r.body, r.at, r.reply_to, r.taken_down_at, r.hidden_at
						 FROM chat_messages r JOIN chat_messages p ON p.id = r.reply_to
						 WHERE p.author = ?1 AND r.author != ?1 AND r.at >= ?2
						   AND r.taken_down_at IS NULL AND r.hidden_at IS NULL
						 ORDER BY r.id DESC LIMIT ?3`
				)
				.bind(v.key, since, limit)
				.all<Row>();
	const [{ results: mentions }, { results: replies }] = await Promise.all([mentionsP, repliesP]);
	const seen = new Set<number>();
	// Every room's own door, asked at once.
	const ids = [...new Set([...mentions, ...replies].map((m) => m.room_id))];
	const rooms = new Map<string, RoomAccess>(
		await Promise.all(ids.map(async (id) => [id, await accessForRoom(db, v, id)] as const))
	);
	const out: (MentionItem & { place: string })[] = [];
	const rows = [
		...mentions.map((m) => ({ m, kind: 'mention' as const })),
		...replies.map((m) => ({ m, kind: 'reply' as const }))
	];
	for (const { m, kind } of rows) {
		if (seen.has(m.id)) continue;
		seen.add(m.id);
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
	const sorted = out.sort((x, y) => y.id - x.id).slice(0, limit);
	if (sorted.length) {
		const { results } = await db
			.prepare(
				`SELECT message_id FROM chat_mention_reads
				 WHERE person = ? AND message_id IN (SELECT value FROM json_each(?))`
			)
			.bind(v.key, JSON.stringify(sorted.map((i) => i.id)))
			.all<{ message_id: number }>();
		const read = new Set(results.map((r) => r.message_id));
		for (const i of sorted) i.read = read.has(i.id);
	}
	return sorted;
}

// ---------- following a reply thread (chat parity package 4) ----------

/**
 * Does the viewer follow this thread? Their own choice when they made one; else yes when they
 * wrote the root or any reply. Their own view only: nobody else can see who follows what.
 */
async function followState(db: D1Database, v: ChatViewer, rootId: number): Promise<boolean> {
	const r = await db
		.prepare(
			`SELECT
			   (SELECT following FROM chat_thread_follows WHERE person = ?1 AND root_id = ?2) AS f,
			   EXISTS (SELECT 1 FROM chat_messages WHERE (id = ?2 OR reply_to = ?2) AND author = ?1) AS mine`
		)
		.bind(v.key, rootId)
		.first<{ f: number | null; mine: number }>();
	return r?.f === null || r?.f === undefined ? !!r?.mine : !!r.f;
}

/** The room's own root message `rootId` (not a reply), shown, in this room. */
async function rootIn(db: D1Database, a: OkAccess, rootId: number): Promise<boolean> {
	if (!Number.isSafeInteger(rootId) || rootId <= 0) return false;
	const r = await db
		.prepare(
			`SELECT 1 AS x FROM chat_messages WHERE id = ? AND room_id = ? AND reply_to IS NULL
			   AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(rootId, a.roomId)
		.first();
	return !!r;
}

/** Follow or unfollow one thread of this room. The person's own mark only. */
export async function setFollow(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	rootId: number,
	on: boolean
): Promise<boolean> {
	if (!v.key || !(await rootIn(db, a, rootId))) return false;
	await db
		.prepare(
			`INSERT INTO chat_thread_follows (person, root_id, following) VALUES (?1, ?2, ?3)
			 ON CONFLICT (person, root_id) DO UPDATE SET following = ?3`
		)
		.bind(v.key, rootId, on ? 1 : 0)
		.run();
	return true;
}

/** The person has read this thread up to `lastId`; never goes back. */
export async function markThreadRead(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	rootId: number,
	lastId: number
): Promise<boolean> {
	if (!v.key || !Number.isSafeInteger(lastId) || lastId <= 0 || !(await rootIn(db, a, rootId)))
		return false;
	const implicit = await followState(db, v, rootId);
	await db
		.prepare(
			`INSERT INTO chat_thread_follows (person, root_id, following, read_id) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (person, root_id) DO UPDATE SET read_id = MAX(read_id, ?4)`
		)
		.bind(v.key, rootId, implicit ? 1 : 0, lastId)
		.run();
	return true;
}

export interface FollowedThread {
	root: number;
	room: string;
	roomLabel: string;
	place: string;
	/** The root message's first words and who wrote it. */
	who: string;
	body: string;
	replies: number;
	lastAt: string;
	/** Replies from other people since this person last opened the thread. */
	unread: number;
	href: string;
}

/**
 * The threads the person follows, newest activity first, each room re-checked by its own door
 * (a room they left drops out). With `countOnly`, just how many have unread replies, restricted to
 * the room ids the caller already holds (the rail's layout), so a count never names a closed room.
 */
export async function followedThreads(
	db: D1Database,
	v: ChatViewer,
	opts: { limit?: number } = {}
): Promise<FollowedThread[]> {
	if (!v.key || typeof (await entry(db, v)) === 'string') return [];
	const limit = Math.min(opts.limit ?? 40, 60);
	const { results } = await db
		.prepare(
			`SELECT r.id, r.room_id, r.author, r.body,
			   (SELECT COUNT(*) FROM chat_messages c WHERE c.reply_to = r.id AND c.taken_down_at IS NULL AND c.hidden_at IS NULL) AS n,
			   (SELECT MAX(c.at) FROM chat_messages c WHERE c.reply_to = r.id AND c.taken_down_at IS NULL AND c.hidden_at IS NULL) AS last_at,
			   (SELECT COUNT(*) FROM chat_messages c WHERE c.reply_to = r.id AND c.author != ?1
			      AND c.taken_down_at IS NULL AND c.hidden_at IS NULL
			      AND c.id > COALESCE(f.read_id, 0)) AS unread
			 FROM chat_messages r
			 LEFT JOIN chat_thread_follows f ON f.root_id = r.id AND f.person = ?1
			 WHERE r.reply_to IS NULL AND r.taken_down_at IS NULL AND r.hidden_at IS NULL
			   AND EXISTS (SELECT 1 FROM chat_messages c WHERE c.reply_to = r.id)
			   AND COALESCE(f.following, CASE WHEN r.author = ?1
			         OR EXISTS (SELECT 1 FROM chat_messages x WHERE x.reply_to = r.id AND x.author = ?1)
			         THEN 1 ELSE 0 END) = 1
			 ORDER BY last_at DESC LIMIT ?2`
		)
		.bind(v.key, limit * 2)
		.all<{
			id: number;
			room_id: string;
			author: string;
			body: string;
			n: number;
			last_at: string | null;
			unread: number;
		}>();
	const rooms = new Map<string, RoomAccess>();
	const out: FollowedThread[] = [];
	for (const t of results) {
		if (out.length >= limit) break;
		if (!rooms.has(t.room_id)) rooms.set(t.room_id, await accessForRoom(db, v, t.room_id));
		const a = rooms.get(t.room_id)!;
		if (!a.ok || a.kind === 'thread') continue;
		out.push({
			root: t.id,
			room: t.room_id,
			roomLabel: roomLabel(a),
			place: placeWords(a),
			who: firstNameOf(t.author),
			body: clipBody(t.body),
			replies: Number(t.n),
			lastAt: t.last_at ?? '',
			unread: Number(t.unread),
			href: mentionHref({ room: t.room_id, id: t.id, root: t.id })
		});
	}
	return out;
}

/** How many followed threads have replies this person has not opened, among rooms they hold. */
export async function threadsUnreadCount(
	db: D1Database,
	v: ChatViewer,
	roomIds: readonly string[]
): Promise<number> {
	if (!v.key || !roomIds.length) return 0;
	const r = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM chat_messages r
			 LEFT JOIN chat_thread_follows f ON f.root_id = r.id AND f.person = ?1
			 WHERE r.room_id IN (SELECT value FROM json_each(?2)) AND r.reply_to IS NULL
			   AND r.taken_down_at IS NULL AND r.hidden_at IS NULL
			   AND COALESCE(f.following, CASE WHEN r.author = ?1
			         OR EXISTS (SELECT 1 FROM chat_messages x WHERE x.reply_to = r.id AND x.author = ?1)
			         THEN 1 ELSE 0 END) = 1
			   AND EXISTS (SELECT 1 FROM chat_messages c WHERE c.reply_to = r.id AND c.author != ?1
			         AND c.taken_down_at IS NULL AND c.hidden_at IS NULL AND c.id > COALESCE(f.read_id, 0))`
		)
		.bind(v.key, JSON.stringify(roomIds))
		.first<{ n: number }>()
		.catch(() => null);
	return Number(r?.n ?? 0);
}

/**
 * Tick one mention or reply as read on the Mentions page, or all of them. Their own mark only; it
 * changes no room's count. Only messages the person's own list would show can be marked.
 */
export async function markMentionsRead(
	db: D1Database,
	v: ChatViewer,
	which: number | 'all',
	now = new Date()
): Promise<boolean> {
	if (!v.key || typeof (await entry(db, v)) === 'string') return false;
	const items = await mentionsAndReplies(db, v, { limit: 80 });
	const ids =
		which === 'all' ? items.map((i) => i.id) : items.filter((i) => i.id === which).map((i) => i.id);
	if (!ids.length) return which === 'all';
	await db.batch(
		ids.map((id) =>
			db
				.prepare(
					`INSERT INTO chat_mention_reads (person, message_id, at) VALUES (?, ?, ?)
					 ON CONFLICT (person, message_id) DO NOTHING`
				)
				.bind(v.key, id, now.toISOString())
		)
	);
	return true;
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
// ---------- pictures (step 5) ----------

interface PictureRow {
	id: string;
	message_id: number;
	room_id: string;
	r2_key: string;
	mime: string;
	width: number;
	media_id: string | null;
	body: string;
	author: string;
	taken_down_at: string | null;
	hidden_at: string | null;
}

/** A picture and its message, then the room's own door. The team never gets a hidden one. */
async function readablePicture(
	db: D1Database,
	v: ChatViewer,
	id: unknown
): Promise<{ row: PictureRow; access: OkAccess } | null> {
	if (!isPictureId(id)) return null;
	const row = await db
		.prepare(
			`SELECT p.id, p.message_id, p.room_id, p.r2_key, p.mime, p.width, p.media_id,
			        m.body, m.author, m.taken_down_at, m.hidden_at
			 FROM chat_pictures p JOIN chat_messages m ON m.id = p.message_id WHERE p.id = ?`
		)
		.bind(id)
		.first<PictureRow>();
	if (!row) return null;
	const access = await accessForRoom(db, v, row.room_id);
	if (!access.ok) return null;
	if ((row.taken_down_at || row.hidden_at) && !access.oversee) return null;
	return { row, access };
}

/**
 * One chat picture, for someone who may open its room right now (`accessForRoom` again, so a
 * person moved off a Sunday crew loses its pictures too). Taken down or hidden: leaders only.
 * Never public, never in the media library unless a leader moves it there.
 */
export async function chatPicture(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	id: unknown
): Promise<{ body: ReadableStream; mime: string } | null> {
	const found = await readablePicture(db, v, id);
	if (!found) return null;
	const obj = await bucket.get(found.row.r2_key);
	return obj ? { body: obj.body, mime: found.row.mime } : null;
}

export type MoveOutcome = { ok: true; mediaId: string } | { ok: false; message: string };

/**
 * A leader (`chat.moderate` and `media.upload`) copies a chat picture into the media library as a
 * draft: no release ticked, so it is not public until a person fills in the release as usual
 * (`isPublicReady`). Only a shown message's picture; once per picture. The chat copy stays.
 */
export async function movePictureToLibrary(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	id: unknown,
	now = new Date()
): Promise<MoveOutcome> {
	if (!can(v.roles, 'chat.moderate') || !can(v.roles, 'media.upload'))
		return { ok: false, message: 'Only leaders move pictures to the library.' };
	const found = await readablePicture(db, v, id);
	if (!found || found.row.taken_down_at || found.row.hidden_at)
		return { ok: false, message: 'That picture is not available now.' };
	const { row } = found;
	if (row.media_id) return { ok: true, mediaId: row.media_id };
	const obj = await bucket.get(row.r2_key);
	if (!obj) return { ok: false, message: 'That picture is not available now.' };
	const bytes = new Uint8Array(await obj.arrayBuffer());
	if (bytes.length > MEDIA_LIMITS.fileBytes)
		return { ok: false, message: 'That picture is too big for the library. Add it there by hand.' };
	const day = now.toISOString().slice(0, 10);
	const r = await createMedia(
		db,
		bucket,
		{
			name: `Chat picture ${day}`,
			files: [{ width: row.width, bytes, mime: row.mime }],
			// The caption may name someone: it stays in chat. The library asks for its own words.
			fields: {},
			draft: true,
			minorsRead: can(v.roles, 'minors.read')
		},
		v.key,
		now
	);
	if (!r.ok) return { ok: false, message: 'The library could not take that picture.' };
	await db
		.prepare(
			`UPDATE chat_pictures SET media_id = ?, moved_by = ?, moved_at = ? WHERE id = ? AND media_id IS NULL`
		)
		.bind(r.media.id, v.key, now.toISOString(), row.id)
		.run();
	await audit(db, v.key, 'chat.picture.move', { picture: row.id, media: r.media.id });
	return { ok: true, mediaId: r.media.id };
}

/** Bump a room's counter after a take-down or hide, so open screens refresh. */
// ---------- files, voice messages, link previews, polls and event cards (build A2) ----------
// docs/CHAT-NEXT-PLAN.md 1d and section 4, docs/REFERENCE.md "Team chat". Every read goes through the
// message's room (`accessForRoom`), every write re-checks the room's posting rule, the person is
// the viewer, nothing is deleted (files are archived, votes and answers taken back).

interface FileRow {
	id: string;
	message_id: number | null;
	room_id: string;
	position: number;
	kind: FileKind;
	mime: string;
	name: string;
	bytes: number;
	width: number;
	height: number;
	duration_ms: number;
	r2_key: string;
	created_by: string;
	transcript: string | null;
	archived_at: string | null;
}

export type UploadOutcome =
	| { ok: true; id: string; kind: FileKind; name: string; bytes: number }
	| { ok: false; problem: FileProblem };

/**
 * Store one file for a message about to be sent in `a`'s room. Its name and its bytes must agree
 * (`checkFile`), programs never pass, pictures and videos follow the same under-18 picture rule as
 * single pictures and lose their location before R2. The daily total is ONE guarded insert. The
 * row has no message until the message is sent, and an unsent file is never served.
 */
export async function uploadAttachment(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	a: OkAccess,
	input: { name: unknown; bytes: Uint8Array; voice?: boolean; durationMs?: unknown },
	now = new Date()
): Promise<UploadOutcome> {
	if (!a.mayPost || !v.key || !can(v.roles, 'chat.post')) return { ok: false, problem: 'closed' };
	const voice = !!input.voice;
	const name = voice
		? `Voice message.${extOf(cleanFileName(input.name)) || 'webm'}`
		: cleanFileName(input.name);
	const check = checkFile(name, input.bytes, voice);
	if (!check.ok) return check;
	if ((check.kind === 'picture' || check.kind === 'video') && !(await mayPostPictures(db, v)))
		return { ok: false, problem: 'closed' };
	let bytes = input.bytes;
	let width = 0;
	let height = 0;
	if (check.kind === 'picture') {
		const size = imageSize(check.mime as (typeof PICTURE_MIMES)[number], bytes);
		if (!size?.width || !size.height) return { ok: false, problem: 'unread' };
		({ width, height } = size);
		bytes = stripLocation(check.mime, bytes).bytes;
	} else if (check.kind === 'video') {
		// MOV is the same box format as MP4; both lose their location boxes the same way.
		bytes = stripLocation('video/mp4', bytes).bytes;
	}
	const dur = Number(input.durationMs);
	const durationMs = voice && Number.isFinite(dur) ? Math.max(0, Math.min(MAX_VOICE_MS, dur)) : 0;
	const id = `f_${hex(8)}`;
	const key = `chat/files/${id}`;
	const at = now.toISOString();
	const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
	const r = await db
		.prepare(
			`INSERT INTO chat_files (id, room_id, kind, mime, name, bytes, width, height, duration_ms, r2_key, created_by, created_at)
			 SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12
			 WHERE COALESCE((SELECT SUM(bytes) FROM chat_files WHERE created_by = ?11 AND created_at > ?13), 0) + ?6 <= ?14`
		)
		.bind(
			id,
			a.roomId,
			check.kind,
			check.mime,
			name,
			bytes.length,
			width,
			height,
			Math.round(durationMs),
			key,
			v.key,
			at,
			since,
			DAILY_FILE_BYTES
		)
		.run();
	if (!r.meta?.changes) return { ok: false, problem: 'daily' };
	try {
		await bucket.put(key, bytes, { httpMetadata: { contentType: check.mime } });
	} catch {
		await db.prepare(`UPDATE chat_files SET archived_at = ? WHERE id = ?`).bind(at, id).run();
		return { ok: false, problem: 'unread' };
	}
	return { ok: true, id, kind: check.kind, name, bytes: bytes.length };
}

/** The files a message is about to carry: the sender's own, for this room, not sent yet. */
async function pendingFiles(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	raw: unknown
): Promise<string[] | 'many' | 'gone'> {
	if (!Array.isArray(raw)) return 'gone';
	const ids = [...new Set(raw)];
	if (ids.length > MAX_FILES) return 'many';
	if (!ids.every(isAttachId)) return 'gone';
	if (!ids.length) return [];
	const { results } = await db
		.prepare(
			`SELECT id FROM chat_files WHERE id IN (SELECT value FROM json_each(?1)) AND created_by = ?2
			   AND room_id = ?3 AND message_id IS NULL AND archived_at IS NULL`
		)
		.bind(JSON.stringify(ids), v.key, a.roomId)
		.all<{ id: string }>();
	return results.length === ids.length ? (ids as string[]) : 'gone';
}

/** Is a reader allowed to see this file's message right now? The room's door, then its state. */
async function readableFile(
	db: D1Database,
	v: ChatViewer,
	id: unknown
): Promise<{ row: FileRow; access: OkAccess } | null> {
	if (!isAttachId(id)) return null;
	const row = await db
		.prepare(
			`SELECT f.*, m.taken_down_at, m.hidden_at FROM chat_files f
			 JOIN chat_messages m ON m.id = f.message_id
			 WHERE f.id = ? AND f.archived_at IS NULL AND m.room_id = f.room_id`
		)
		.bind(id)
		.first<FileRow & { taken_down_at: string | null; hidden_at: string | null }>();
	if (!row) return null;
	const access = await accessForRoom(db, v, row.room_id);
	if (!access.ok) return null;
	if ((row.taken_down_at || row.hidden_at) && !access.oversee) return null;
	return { row, access };
}

/**
 * One chat file for someone who may open its room right now. `range` is a byte range for audio
 * and video players. Never public, never saved offline; the route serves every non-picture as a
 * download, sandboxed.
 */
export async function chatAttachment(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	id: unknown,
	range?: { offset: number; length?: number }
): Promise<{
	body: ReadableStream;
	mime: string;
	name: string;
	kind: FileKind;
	size: number;
	range: { offset: number; length: number } | null;
} | null> {
	const found = await readableFile(db, v, id);
	if (!found) return null;
	const { row } = found;
	const want =
		range && range.offset >= 0 && range.offset < row.bytes
			? {
					offset: range.offset,
					length: Math.min(range.length ?? row.bytes - range.offset, row.bytes - range.offset)
				}
			: null;
	const obj = await bucket.get(row.r2_key, want ? { range: want } : undefined);
	if (!obj || !('body' in obj)) return null;
	return {
		body: obj.body,
		mime: row.mime,
		name: row.name,
		kind: row.kind,
		size: row.bytes,
		range: want
	};
}

export type TranscriptOutcome =
	{ ok: true; text: string } | { ok: false; reason: 'gone' | 'dm' | 'off' | 'limit' | 'failed' };

/**
 * A voice message's words, on a reader's request: Whisper through the existing Workers AI binding
 * (never another model), at most MAX_TRANSCRIPTS_PER_DAY a day, never in a DM. The audio is only
 * read, never sent anywhere else and never kept apart from its message. Asked once, kept with the
 * file for everyone who can open the room.
 */
export async function transcribeVoice(
	db: D1Database,
	bucket: R2Bucket,
	ai: AiBinding | undefined,
	v: ChatViewer,
	id: unknown,
	now = new Date()
): Promise<TranscriptOutcome> {
	const found = await readableFile(db, v, id);
	if (!found || found.row.kind !== 'voice') return { ok: false, reason: 'gone' };
	if (found.access.kind === 'dm') return { ok: false, reason: 'dm' };
	if (found.row.transcript !== null) return { ok: true, text: found.row.transcript };
	if (!ai) return { ok: false, reason: 'off' };
	const day = todayIso(now);
	const counted = await db
		.prepare(
			`INSERT INTO chat_transcript_days (day, calls) VALUES (?1, 1)
			 ON CONFLICT (day) DO UPDATE SET calls = calls + 1 WHERE calls < ?2`
		)
		.bind(day, MAX_TRANSCRIPTS_PER_DAY)
		.run();
	if (!counted.meta?.changes) return { ok: false, reason: 'limit' };
	const obj = await bucket.get(found.row.r2_key);
	if (!obj) return { ok: false, reason: 'gone' };
	const words = await transcribe(ai, new Uint8Array(await obj.arrayBuffer()), 25_000);
	if (words === null) return { ok: false, reason: 'failed' };
	const text = [...words.replace(/\s+/g, ' ').trim()].slice(0, MAX_TRANSCRIPT).join('');
	await db
		.prepare(
			`UPDATE chat_files SET transcript = ?, transcript_at = ? WHERE id = ? AND transcript IS NULL`
		)
		.bind(text, now.toISOString(), found.row.id)
		.run();
	return { ok: true, text };
}

/** Leaders' settings: what chat's files take up (counts and bytes, never who). */
export async function chatStorage(
	db: D1Database
): Promise<{ files: number; fileBytes: number; pictures: number; pictureBytes: number }> {
	const [f, p] = await Promise.all([
		db
			.prepare(
				`SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS b FROM chat_files WHERE archived_at IS NULL`
			)
			.first<{ n: number; b: number }>(),
		db
			.prepare(`SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS b FROM chat_pictures`)
			.first<{ n: number; b: number }>()
	]);
	return {
		files: Number(f?.n ?? 0),
		fileBytes: Number(f?.b ?? 0),
		pictures: Number(p?.n ?? 0),
		pictureBytes: Number(p?.b ?? 0)
	};
}

// ---------- link previews ----------

/** Which link a new message previews: a hub page (from the hub's own data) or an https page. */
function previewFor(
	body: string,
	hubOrigins: readonly string[]
): { kind: 'web' | 'hub'; url: string } | null {
	const link = firstLink(body);
	if (!link) return null;
	const u = new URL(link);
	if (hubOrigins.includes(u.origin)) {
		const path = u.pathname.replace(/\/+$/, '') || '/';
		return path.startsWith('/my') || path.startsWith('/admin') ? { kind: 'hub', url: path } : null;
	}
	return { kind: 'web', url: link };
}

const sha16 = async (s: string) =>
	[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
		.slice(0, 8)
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');

/** How long a fetched card is trusted before a new message fetches it again. */
const PREVIEW_FRESH_MS = 7 * 24 * 3600_000;

/**
 * Fetch and keep the card for a sent message's link (run in `waitUntil` after the post, never on a
 * page GET). Once per address; its picture is copied into R2 after `stripLocation`. Bumps the room
 * so readers draw the card. Never throws.
 */
export async function storePreview(
	db: D1Database,
	bucket: R2Bucket,
	roomId: string,
	url: string,
	now = new Date(),
	fetcher?: (input: string, init?: RequestInit) => Promise<Response>
): Promise<number | null> {
	try {
		const known = await db
			.prepare(`SELECT id, fetched_at FROM chat_previews WHERE url = ?`)
			.bind(url)
			.first<{ id: string; fetched_at: string }>();
		if (known && now.getTime() - Date.parse(known.fetched_at) < PREVIEW_FRESH_MS) return null;
		const got = await fetchPreview(url, fetcher);
		const id = known?.id ?? `lp_${await sha16(url)}`;
		let thumbKey: string | null = null;
		let thumbMime: string | null = null;
		if (got?.thumb) {
			thumbKey = `chat/previews/${id}`;
			thumbMime = got.thumb.mime;
			await bucket.put(thumbKey, stripLocation(got.thumb.mime, got.thumb.bytes).bytes, {
				httpMetadata: { contentType: got.thumb.mime }
			});
		}
		await db
			.prepare(
				`INSERT INTO chat_previews (id, url, ok, site, title, description, thumb_key, thumb_mime, fetched_at)
				 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
				 ON CONFLICT (url) DO UPDATE SET ok = excluded.ok, site = excluded.site,
				   title = excluded.title, description = excluded.description,
				   thumb_key = excluded.thumb_key, thumb_mime = excluded.thumb_mime,
				   fetched_at = excluded.fetched_at`
			)
			.bind(
				id,
				url,
				got ? 1 : 0,
				got?.meta.site ?? '',
				got?.meta.title ?? '',
				got?.meta.description ?? '',
				thumbKey,
				thumbMime,
				now.toISOString()
			)
			.run();
		return got ? await bump(db, roomId) : null;
	} catch {
		return null;
	}
}

/** A preview's picture, for anyone who may read chat (the hub's copy of a public page's picture). */
export async function previewThumb(
	db: D1Database,
	bucket: R2Bucket,
	v: ChatViewer,
	id: unknown
): Promise<{ body: ReadableStream; mime: string } | null> {
	if (!isPreviewId(id) || !can(v.roles, 'chat.read') || !(await chatAvailable(db, v))) return null;
	const row = await db
		.prepare(`SELECT thumb_key, thumb_mime FROM chat_previews WHERE id = ? AND ok = 1`)
		.bind(id)
		.first<{ thumb_key: string | null; thumb_mime: string | null }>();
	if (!row?.thumb_key || !row.thumb_mime) return null;
	const obj = await bucket.get(row.thumb_key);
	return obj ? { body: obj.body, mime: row.thumb_mime } : null;
}

/** The writer takes the preview off their own message. Kept, marked removed. */
export async function removePreview(
	db: D1Database,
	v: ChatViewer,
	messageId: number
): Promise<ChangeOutcome> {
	if (!Number.isSafeInteger(messageId) || !v.key) return { ok: false };
	const r = await db
		.prepare(
			`UPDATE chat_message_previews SET removed_at = ?1 WHERE message_id = ?2 AND removed_at IS NULL
			   AND (SELECT author FROM chat_messages WHERE id = ?2) = ?3`
		)
		.bind(new Date().toISOString(), messageId, v.key)
		.run();
	if (!r.meta?.changes) return { ok: false };
	const roomId = await roomOf(db, messageId);
	if (!roomId) return { ok: false };
	const access = await accessForRoom(db, v, roomId);
	if (!access.ok) return { ok: false };
	return { ok: true, roomId, rev: await bump(db, roomId) };
}

// ---------- polls ----------

interface PollRow {
	message_id: number;
	room_id: string;
	closes_at: string;
	hide_results: number;
	suggest: number;
	created_by: string;
	closed_at: string | null;
}

const pollClosed = (p: Pick<PollRow, 'closes_at' | 'closed_at'>, now: Date) =>
	!!p.closed_at || Date.parse(p.closes_at) <= now.getTime();

/** A poll in `a`'s room on a shown message, or null. */
async function pollIn(db: D1Database, a: OkAccess, messageId: number): Promise<PollRow | null> {
	if (!Number.isSafeInteger(messageId) || messageId <= 0) return null;
	return db
		.prepare(
			`SELECT p.* FROM chat_polls p JOIN chat_messages m ON m.id = p.message_id
			 WHERE p.message_id = ? AND p.room_id = ? AND m.taken_down_at IS NULL AND m.hidden_at IS NULL`
		)
		.bind(messageId, a.roomId)
		.first<PollRow>();
}

export type PollOutcome =
	| { ok: true; roomId: string; rev: number }
	| { ok: false; reason: 'gone' | 'closed' | 'suggest' | 'full' | PollProblem };

/** Vote for one option (replacing the person's vote) or take it back (`optionId` null). */
export async function votePoll(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	optionId: number | null,
	now = new Date()
): Promise<PollOutcome> {
	if (!a.mayPost || !v.key) return { ok: false, reason: 'gone' };
	const poll = await pollIn(db, a, messageId);
	if (!poll) return { ok: false, reason: 'gone' };
	if (pollClosed(poll, now)) return { ok: false, reason: 'closed' };
	const at = now.toISOString();
	const take = db
		.prepare(
			`UPDATE chat_poll_votes SET removed_at = ? WHERE message_id = ? AND person = ? AND removed_at IS NULL`
		)
		.bind(at, messageId, v.key);
	if (optionId === null) {
		await take.run();
	} else {
		if (!Number.isSafeInteger(optionId)) return { ok: false, reason: 'gone' };
		const [, put] = await db.batch([
			take,
			db
				.prepare(
					`INSERT INTO chat_poll_votes (message_id, option_id, person, at)
					 SELECT ?1, ?2, ?3, ?4 WHERE EXISTS
					   (SELECT 1 FROM chat_poll_options WHERE id = ?2 AND message_id = ?1)`
				)
				.bind(messageId, optionId, v.key, at)
		]);
		if (!put.meta?.changes) return { ok: false, reason: 'gone' };
	}
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

/** Suggest an option on a poll that allows it. ONE guarded insert holds the ten-option cap. */
export async function suggestOption(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	raw: unknown,
	now = new Date()
): Promise<PollOutcome> {
	if (!a.mayPost || !v.key) return { ok: false, reason: 'gone' };
	const poll = await pollIn(db, a, messageId);
	if (!poll) return { ok: false, reason: 'gone' };
	if (pollClosed(poll, now)) return { ok: false, reason: 'closed' };
	if (!poll.suggest) return { ok: false, reason: 'suggest' };
	const label = cleanOption(raw);
	if (!label) return { ok: false, reason: 'option' };
	const r = await db
		.prepare(
			`INSERT INTO chat_poll_options (message_id, label, added_by, added_at)
			 SELECT ?1, ?2, ?3, ?4
			 WHERE (SELECT COUNT(*) FROM chat_poll_options WHERE message_id = ?1) < ?5
			   AND NOT EXISTS (SELECT 1 FROM chat_poll_options WHERE message_id = ?1 AND lower(label) = lower(?2))`
		)
		.bind(messageId, label, v.key, now.toISOString(), MAX_OPTIONS)
		.run();
	if (!r.meta?.changes) {
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM chat_poll_options WHERE message_id = ?`)
			.bind(messageId)
			.first<{ n: number }>();
		return { ok: false, reason: Number(n?.n ?? 0) >= MAX_OPTIONS ? 'full' : 'same' };
	}
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

/** The maker or a room moderator closes a poll before its time. */
export async function closePoll(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	now = new Date()
): Promise<PollOutcome> {
	const poll = await pollIn(db, a, messageId);
	if (!poll || !v.key || (poll.created_by !== v.key && !a.moderate))
		return { ok: false, reason: 'gone' };
	if (pollClosed(poll, now)) return { ok: false, reason: 'closed' };
	await db
		.prepare(`UPDATE chat_polls SET closed_at = ? WHERE message_id = ? AND closed_at IS NULL`)
		.bind(now.toISOString(), messageId)
		.run();
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

export interface PollListItem {
	id: number;
	question: string;
	closed: boolean;
	closesAt: string;
	voters: number;
	root: number | null;
}

/** The room's polls, newest first (the poll list in the room). Shown messages only. */
export async function listPolls(
	db: D1Database,
	a: OkAccess,
	now = new Date()
): Promise<PollListItem[]> {
	const { results } = await db
		.prepare(
			`SELECT p.message_id, p.closes_at, p.closed_at, m.body, m.reply_to,
			        (SELECT COUNT(*) FROM chat_poll_votes v WHERE v.message_id = p.message_id AND v.removed_at IS NULL) AS voters
			 FROM chat_polls p JOIN chat_messages m ON m.id = p.message_id
			 WHERE p.room_id = ? AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 ORDER BY p.message_id DESC LIMIT 40`
		)
		.bind(a.roomId)
		.all<{
			message_id: number;
			closes_at: string;
			closed_at: string | null;
			body: string;
			reply_to: number | null;
			voters: number;
		}>();
	return results.map((r) => ({
		id: r.message_id,
		question: snippetOf(plainWords(r.body), 120),
		closed: pollClosed(r, now),
		closesAt: r.closes_at,
		voters: Number(r.voters),
		root: r.reply_to
	}));
}

// ---------- event cards ----------

/** May this reader see what a card points at? The board's own rule; drafts never. */
async function cardSubject(
	db: D1Database,
	v: ChatViewer,
	kind: CardKind,
	id: string
): Promise<{ kind: 'event'; event: HubEvent } | { kind: 'shoot'; shoot: Shoot } | null> {
	if (!isSubjectId(id)) return null;
	if (kind === 'event') {
		if (!can(v.roles, 'events.read')) return null;
		const event = await getEvent(db, id);
		if (!event || event.draft) return null;
		const youthOn = await youthAccountOn(db).catch(() => false);
		return onTeams(event, readableTeams(v.roles, youthOn)) ? { kind, event } : null;
	}
	if (!can(v.roles, 'shoots.read')) return null;
	const shoot = await getShoot(db, id);
	return shoot ? { kind, shoot } : null;
}

export interface CardPick {
	kind: CardKind;
	id: string;
	title: string;
	when: string;
}

/** What the + sheet's Event action offers: upcoming events and shoots this person can open. */
export async function cardChoices(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<CardPick[]> {
	const today = todayIso(now);
	const out: CardPick[] = [];
	if (can(v.roles, 'events.read')) {
		const youthOn = await youthAccountOn(db).catch(() => false);
		const teams = readableTeams(v.roles, youthOn);
		for (const e of await listEvents(db, { from: today }))
			if (!e.draft && e.status === 'open' && e.date >= today && onTeams(e, teams))
				out.push({
					kind: 'event',
					id: e.id,
					title: e.title,
					when: `${dayDate(e.date)}, ${eventTimeWords(e)}`
				});
	}
	if (can(v.roles, 'shoots.read'))
		for (const s of await listShoots(db))
			if (s.status === 'open' && s.date >= today)
				out.push({
					kind: 'shoot',
					id: s.id,
					title: s.title,
					when: `${dayDate(s.date)}, ${eventTimeWords(s)}`
				});
	return out.sort((x, y) => x.when.localeCompare(y.when)).slice(0, 30);
}

export type CardOutcome =
	{ ok: true; roomId: string; rev: number } | { ok: false; reason: keyof typeof CARD_WORDS };

/**
 * Yes, Maybe or No on a card. Yes takes a place ONLY through the board's own path (`takePlace` or
 * `claimShoot`, which hold their guarded inserts and training rules), and only for someone on the
 * rota with `team.enter`, as on the board. Maybe and No are the person's own answer.
 */
export async function answerCard(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messageId: number,
	answer: unknown,
	choice: unknown,
	now = new Date()
): Promise<CardOutcome> {
	if (!isCardAnswer(answer) || !Number.isSafeInteger(messageId) || !v.key)
		return { ok: false, reason: 'cant' };
	const card = await db
		.prepare(
			`SELECT c.kind, c.subject_id FROM chat_cards c JOIN chat_messages m ON m.id = c.message_id
			 WHERE c.message_id = ? AND m.room_id = ? AND m.taken_down_at IS NULL AND m.hidden_at IS NULL`
		)
		.bind(messageId, a.roomId)
		.first<{ kind: CardKind; subject_id: string }>();
	if (!card) return { ok: false, reason: 'missing' };
	const subject = await cardSubject(db, v, card.kind, card.subject_id);
	if (!subject) return { ok: false, reason: 'missing' };
	const today = todayIso(now);
	const holds =
		subject.kind === 'event'
			? subject.event.roles.some((r) => r.places.some((p) => p.person === v.rota))
			: subject.shoot.claims.some((c) => c.person === v.rota);
	const at = now.toISOString();
	const clear = db
		.prepare(
			`UPDATE chat_card_answers SET removed_at = ? WHERE message_id = ? AND person = ? AND removed_at IS NULL`
		)
		.bind(at, messageId, v.key);
	if (answer === 'yes') {
		if (!v.rota || !can(v.roles, 'team.enter')) return { ok: false, reason: 'notyou' };
		if (holds) return { ok: false, reason: 'already' };
		const pick = typeof choice === 'string' ? choice : '';
		if (subject.kind === 'event') {
			const open = subject.event.roles.filter((r) => r.places.length < r.needs);
			const role = pick || (open.length === 1 ? open[0].id : '');
			if (!role) return { ok: false, reason: open.length ? 'pick' : 'full' };
			const r = await takePlace(db, subject.event.id, role, v.rota, today, now);
			if (!r.ok)
				return {
					ok: false,
					reason:
						r.reason === 'full' ||
						r.reason === 'already' ||
						r.reason === 'trained' ||
						r.reason === 'missing'
							? r.reason
							: r.reason === 'closed' || r.reason === 'past'
								? 'closed'
								: 'cant'
				};
		} else {
			const jobs = jobsFor(subject.shoot.kind);
			const job = jobs.length === 1 ? jobs[0] : pick;
			if (!job) return { ok: false, reason: 'pick' };
			const r = await claimShoot(db, subject.shoot.id, v.rota, job, today, now);
			if (!r.ok)
				return {
					ok: false,
					reason:
						r.reason === 'full' || r.reason === 'already' || r.reason === 'missing'
							? r.reason
							: r.reason === 'closed' || r.reason === 'past'
								? 'closed'
								: 'cant'
				};
		}
		await clear.run();
	} else {
		// A place is given back on its board ("I can't now"), never from a chat card.
		if (holds) return { ok: false, reason: 'already' };
		await db.batch([
			clear,
			db
				.prepare(
					`INSERT INTO chat_card_answers (message_id, person, answer, at) VALUES (?, ?, ?, ?)`
				)
				.bind(messageId, v.key, answer, at)
		]);
	}
	return { ok: true, roomId: a.roomId, rev: await bump(db, a.roomId) };
}

function cardView(
	subject: Awaited<ReturnType<typeof cardSubject>>,
	kind: CardKind,
	v: ChatViewer,
	answers: { person: string; answer: string }[],
	today: string
): CardView {
	if (!subject) return { kind, hidden: true };
	const maybe = answers.filter((x) => x.answer === 'maybe');
	const own = answers.find((x) => x.person === v.key)?.answer as CardAnswer | undefined;
	const mayTake = !!v.rota && can(v.roles, 'team.enter');
	if (subject.kind === 'event') {
		const e = subject.event;
		const people = e.roles.flatMap((r) => r.places.map((p) => p.person));
		const open = e.roles.reduce((n, r) => n + Math.max(0, r.needs - r.places.length), 0);
		const mine = v.rota && people.includes(v.rota) ? 'yes' : (own ?? null);
		return {
			kind,
			id: e.id,
			title: e.title,
			when: `${dayDate(e.date)}, ${eventTimeWords(e)}`,
			place: e.place,
			going: people
				.filter((p) => !isGuestKey(p))
				.map(firstNameOf)
				.slice(0, 12),
			maybe: maybe.map((x) => firstNameOf(x.person)).slice(0, 12),
			no: answers.filter((x) => x.answer === 'no').length,
			open,
			mine,
			href: '/my/events',
			choices: e.roles
				.filter((r) => r.places.length < r.needs)
				.map((r) => ({ id: r.id, label: r.name, open: r.needs - r.places.length })),
			closed: e.status !== 'open' || e.date < today,
			mayTake
		};
	}
	const s = subject.shoot;
	const people = s.claims.map((c) => c.person);
	const open = Math.max(0, s.needs - s.claims.length);
	const jobs = jobsFor(s.kind);
	return {
		kind,
		id: s.id,
		title: s.title,
		when: `${dayDate(s.date)}, ${eventTimeWords(s)}`,
		place: s.place,
		going: people.map(firstNameOf).slice(0, 12),
		maybe: maybe.map((x) => firstNameOf(x.person)).slice(0, 12),
		no: answers.filter((x) => x.answer === 'no').length,
		open,
		mine: v.rota && people.includes(v.rota) ? 'yes' : (own ?? null),
		href: '/my/shoots',
		choices:
			jobs.length > 1 && open > 0
				? jobs.map((j) => ({ id: j, label: j === 'photo' ? 'Photos' : 'Video', open }))
				: [],
		closed: s.status !== 'open' || s.date < today,
		mayTake
	};
}

// ---------- drawing a page of messages ----------

/**
 * Files, previews, polls and cards for a page of messages, a few queries for the whole page. Like
 * pictures: the team gets them only on a shown message; leaders (`chat.oversee`) keep a taken-down
 * or hidden message's files as its record. Previews, polls and cards only on shown messages.
 */
async function withExtras(
	db: D1Database,
	v: ChatViewer,
	a: OkAccess,
	messages: ChatMessage[],
	now = new Date()
): Promise<void> {
	const seen = messages.filter((m) => m.state === 'shown' || a.oversee).map((m) => m.id);
	const shown = messages.filter((m) => m.state === 'shown').map((m) => m.id);
	if (!seen.length) return;
	const all = JSON.stringify(seen);
	const live = JSON.stringify(shown);
	const [files, previews, polls, cards] = await Promise.all([
		db
			.prepare(
				`SELECT * FROM chat_files WHERE message_id IN (SELECT value FROM json_each(?))
				   AND archived_at IS NULL ORDER BY message_id, position`
			)
			.bind(all)
			.all<FileRow>(),
		db
			.prepare(
				`SELECT mp.message_id, mp.kind, mp.url, p.id, p.ok, p.site, p.title, p.description, p.thumb_key
				 FROM chat_message_previews mp LEFT JOIN chat_previews p ON p.url = mp.url
				 WHERE mp.message_id IN (SELECT value FROM json_each(?)) AND mp.removed_at IS NULL`
			)
			.bind(live)
			.all<{
				message_id: number;
				kind: 'web' | 'hub';
				url: string;
				id: string | null;
				ok: number | null;
				site: string | null;
				title: string | null;
				description: string | null;
				thumb_key: string | null;
			}>(),
		db
			.prepare(`SELECT * FROM chat_polls WHERE message_id IN (SELECT value FROM json_each(?))`)
			.bind(live)
			.all<PollRow>(),
		db
			.prepare(
				`SELECT message_id, kind, subject_id FROM chat_cards WHERE message_id IN (SELECT value FROM json_each(?))`
			)
			.bind(live)
			.all<{ message_id: number; kind: CardKind; subject_id: string }>()
	]);
	const byId = new Map(messages.map((m) => [m.id, m]));
	for (const f of files.results) {
		const m = byId.get(f.message_id ?? 0);
		if (!m) continue;
		(m.files ??= []).push({
			id: f.id,
			kind: f.kind,
			name: f.name,
			mime: f.mime,
			bytes: f.bytes,
			width: f.width,
			height: f.height,
			durationMs: f.duration_ms,
			url: attachUrl(f.id),
			download: attachUrl(f.id, true),
			...(f.transcript !== null ? { transcript: f.transcript } : {}),
			...(f.kind === 'voice' && f.transcript === null && a.kind !== 'dm'
				? { mayTranscribe: true }
				: {})
		});
	}
	if (previews.results.length) {
		const places = placesFor(v.roles);
		for (const p of previews.results) {
			const m = byId.get(p.message_id);
			if (!m) continue;
			if (p.kind === 'hub') {
				const place = places
					.filter((x) => p.url === x.path || p.url.startsWith(`${x.path}/`))
					.sort((x, y) => y.path.length - x.path.length)[0];
				if (place)
					m.preview = { kind: 'hub', path: p.url, title: place.words[0], mayRemove: m.mine };
			} else if (p.ok && p.id) {
				m.preview = {
					kind: 'web',
					url: p.url,
					site: p.site ?? '',
					title: p.title ?? '',
					description: p.description ?? '',
					thumb: p.thumb_key ? previewThumbUrl(p.id) : null,
					video: videoOf(p.url),
					mayRemove: m.mine
				};
			}
		}
	}
	if (polls.results.length) {
		const ids = JSON.stringify(polls.results.map((p) => p.message_id));
		const [opts, votes] = await Promise.all([
			db
				.prepare(
					`SELECT id, message_id, label, added_by FROM chat_poll_options
					 WHERE message_id IN (SELECT value FROM json_each(?)) ORDER BY id`
				)
				.bind(ids)
				.all<{ id: number; message_id: number; label: string; added_by: string }>(),
			db
				.prepare(
					`SELECT message_id, option_id, person FROM chat_poll_votes
					 WHERE message_id IN (SELECT value FROM json_each(?)) AND removed_at IS NULL ORDER BY at`
				)
				.bind(ids)
				.all<{ message_id: number; option_id: number; person: string }>()
		]);
		for (const p of polls.results) {
			const m = byId.get(p.message_id);
			if (!m) continue;
			const closed = pollClosed(p, now);
			const hideResults = !!p.hide_results;
			const show = countsShown({ hideResults, closed });
			const vs = votes.results.filter((x) => x.message_id === p.message_id);
			m.poll = {
				closesAt: p.closed_at ?? p.closes_at,
				closed,
				hideResults,
				suggest: !!p.suggest,
				voters: vs.length,
				mayClose: !closed && (p.created_by === v.key || a.moderate),
				mayVote: !closed && a.mayPost,
				options: opts.results
					.filter((o) => o.message_id === p.message_id)
					.map((o) => {
						const mine = vs.filter((x) => x.option_id === o.id);
						return {
							id: o.id,
							label: o.label,
							count: show ? mine.length : null,
							names: show ? mine.map((x) => firstNameOf(x.person)).slice(0, 12) : null,
							mine: mine.some((x) => x.person === v.key),
							suggested: o.added_by !== p.created_by
						};
					})
			};
		}
	}
	if (cards.results.length) {
		const today = todayIso(now);
		const { results: answers } = await db
			.prepare(
				`SELECT message_id, person, answer FROM chat_card_answers
				 WHERE message_id IN (SELECT value FROM json_each(?)) AND removed_at IS NULL ORDER BY at`
			)
			.bind(JSON.stringify(cards.results.map((c) => c.message_id)))
			.all<{ message_id: number; person: string; answer: string }>();
		const subjects = await Promise.all(
			cards.results.map((c) => cardSubject(db, v, c.kind, c.subject_id).catch(() => null))
		);
		cards.results.forEach((c, i) => {
			const m = byId.get(c.message_id);
			if (!m) return;
			m.card = cardView(
				subjects[i],
				c.kind,
				v,
				answers.filter((x) => x.message_id === c.message_id),
				today
			);
		});
	}
}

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

// ---------- settings, drafts, favourites (build A1) ----------
//
// A person's own chat choices live here, keyed by `personKey`, never localStorage (only the voice
// device ids stay on a device). Nothing here is emailed, pushed or sent to the Sheet, and a
// person only ever reads or writes their own rows.

interface PrefsRow {
	density: string;
	avatars: number;
	clock24: number;
	gif_autoplay: number;
	spacing: string;
	dm_from: string;
	room_level: string;
	dm_level: string;
	sounds: number;
	enter_new_line: number;
	skin_tone: number;
	link_previews: number;
	read_when: string;
	members_open: number;
}

/** Anyone's chat choices, defaults when they never saved any. Server side only. */
export async function chatPrefsOf(db: D1Database, person: string): Promise<ChatPrefs> {
	if (!person) return { ...DEFAULT_PREFS };
	const r = await db
		.prepare(
			`SELECT density, avatars, clock24, gif_autoplay, spacing, dm_from, room_level, dm_level, sounds, enter_new_line,
			   skin_tone, link_previews, read_when, members_open
			 FROM chat_prefs WHERE person = ?`
		)
		.bind(person)
		.first<PrefsRow>();
	if (!r) return { ...DEFAULT_PREFS };
	return cleanPrefs({
		density: r.density,
		avatars: !!r.avatars,
		clock24: !!r.clock24,
		gifAutoplay: !!r.gif_autoplay,
		spacing: r.spacing,
		dmFrom: r.dm_from,
		roomLevel: r.room_level,
		dmLevel: r.dm_level,
		sounds: !!r.sounds,
		enterNewLine: !!r.enter_new_line,
		skinTone: r.skin_tone,
		linkPreviews: !!r.link_previews,
		readWhen: r.read_when,
		membersOpen: !!r.members_open
	});
}

/** Save a change to the viewer's own choices; only known keys and values are taken. */
export async function saveChatPrefs(
	db: D1Database,
	v: ChatViewer,
	raw: Record<string, unknown>,
	now = new Date()
): Promise<ChatPrefs | null> {
	if (!v.key || !(await chatAvailable(db, v))) return null;
	const p = cleanPrefs(raw, await chatPrefsOf(db, v.key));
	await db
		.prepare(
			`INSERT INTO chat_prefs (person, density, avatars, clock24, gif_autoplay, spacing, dm_from, room_level, dm_level, updated_at, sounds, enter_new_line, skin_tone, link_previews, read_when, members_open)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16)
			 ON CONFLICT (person) DO UPDATE SET density = ?2, avatars = ?3, clock24 = ?4, gif_autoplay = ?5,
			   spacing = ?6, dm_from = ?7, room_level = ?8, dm_level = ?9, updated_at = ?10, sounds = ?11, enter_new_line = ?12,
			   skin_tone = ?13, link_previews = ?14, read_when = ?15, members_open = ?16`
		)
		.bind(
			v.key,
			p.density,
			p.avatars ? 1 : 0,
			p.clock24 ? 1 : 0,
			p.gifAutoplay ? 1 : 0,
			p.spacing,
			p.dmFrom,
			p.roomLevel,
			p.dmLevel,
			now.toISOString(),
			p.sounds ? 1 : 0,
			p.enterNewLine ? 1 : 0,
			p.skinTone,
			p.linkPreviews ? 1 : 0,
			p.readWhen,
			p.membersOpen ? 1 : 0
		)
		.run();
	return p;
}

export interface RoomPref {
	level: Level | null;
	muteUntil: string | null;
}

type PrefRow = {
	room_id: string;
	level: string | null;
	mute_until: string | null;
	pinned_at: string | null;
	hidden_after: number | null;
};

/**
 * Every room choice the viewer made, in one read: the notification choices and the rail places
 * both come from it, so a page that wants both asks once (timing.ts shares identical reads).
 */
const prefRows = (db: D1Database, key: string) =>
	db
		.prepare(
			`SELECT room_id, level, mute_until, pinned_at, hidden_after FROM chat_room_prefs WHERE person = ?`
		)
		.bind(key)
		.all<PrefRow>()
		.then((r) => r.results);

/** The viewer's own per-room notification choices, by room id. */
export async function roomPrefsFor(
	db: D1Database,
	v: ChatViewer
): Promise<Record<string, RoomPref>> {
	if (!v.key) return {};
	const results = await prefRows(db, v.key);
	return Object.fromEntries(
		results.map((r) => [
			r.room_id,
			{ level: isLevel(r.level) ? r.level : null, muteUntil: r.mute_until }
		])
	);
}

/**
 * Set one room's level or mute for the viewer. The room must open for them (`accessForRoom`).
 * Stored now; build B reads it when it delivers notifications.
 */
export async function setRoomPref(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	change: { level?: unknown; mute?: unknown },
	now = new Date()
): Promise<boolean> {
	if (!isRoomId(roomId) || !(await accessForRoom(db, v, roomId, now)).ok) return false;
	const level =
		change.level === undefined ? undefined : isLevel(change.level) ? change.level : null;
	const mute = change.mute === undefined ? undefined : muteUntil(change.mute, now);
	if (level === undefined && mute === undefined) return false;
	const before = (await roomPrefsFor(db, v))[roomId];
	await db
		.prepare(
			`INSERT INTO chat_room_prefs (person, room_id, level, mute_until, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (person, room_id) DO UPDATE SET level = ?3, mute_until = ?4, updated_at = ?5`
		)
		.bind(
			v.key,
			roomId,
			level === undefined ? (before?.level ?? null) : level,
			mute === undefined ? (before?.muteUntil ?? null) : mute,
			now.toISOString()
		)
		.run();
	return true;
}

/** Where a person put a room in their own rail: pinned to the top, or hidden until it speaks. */
interface RoomPlace {
	pinned: boolean;
	/** The room's newest message when it was hidden; null when it is not hidden. */
	hiddenAfter: number | null;
}

async function roomPlacesFor(db: D1Database, v: ChatViewer): Promise<Map<string, RoomPlace>> {
	const out = new Map<string, RoomPlace>();
	if (!v.key) return out;
	for (const r of await prefRows(db, v.key))
		if (r.pinned_at || r.hidden_after != null)
			out.set(r.room_id, { pinned: !!r.pinned_at, hiddenAfter: r.hidden_after });
	return out;
}

/** Hidden only while nothing newer has been said: a new message brings the conversation back. */
const isHidden = (p: RoomPlace | undefined, top = 0) =>
	p?.hiddenAfter != null && top <= p.hiddenAfter;

/**
 * Pin a room to the top of the viewer's own rail, or hide a direct message from their list until
 * someone says something in it. Their own view only: nobody else sees either, nothing is left,
 * archived or deleted, and the room must open for them (`accessForRoom`). Only a direct message
 * can be hidden (a room is muted instead).
 */
export async function setRoomPlace(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	change: { pin?: unknown; hide?: unknown },
	now = new Date()
): Promise<boolean> {
	if (!isRoomId(roomId)) return false;
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok) return false;
	const pin = typeof change.pin === 'boolean' ? change.pin : undefined;
	const hide = typeof change.hide === 'boolean' ? change.hide : undefined;
	if (pin === undefined && hide === undefined) return false;
	if (hide !== undefined && a.kind !== 'dm') return false;
	const at = now.toISOString();
	if (pin !== undefined)
		await db
			.prepare(
				`INSERT INTO chat_room_prefs (person, room_id, pinned_at, updated_at) VALUES (?1, ?2, ?3, ?4)
				 ON CONFLICT (person, room_id) DO UPDATE SET pinned_at = ?3, updated_at = ?4`
			)
			.bind(v.key, a.roomId, pin ? at : null, at)
			.run();
	if (hide !== undefined)
		await db
			.prepare(
				`INSERT INTO chat_room_prefs (person, room_id, hidden_after, updated_at)
				 VALUES (?1, ?2, CASE WHEN ?3 THEN COALESCE((SELECT MAX(id) FROM chat_messages WHERE room_id = ?2), 0) END, ?4)
				 ON CONFLICT (person, room_id) DO UPDATE SET hidden_after = excluded.hidden_after, updated_at = ?4`
			)
			.bind(v.key, a.roomId, hide ? 1 : 0, at)
			.run();
	return true;
}

/**
 * Mark one room read, or unread, from the rail. Read moves the marker to the room's newest
 * message (`markRead`). Unread is the one place the marker goes back, and only because the
 * person asked: to just before the newest shown message that somebody else wrote, so the room
 * counts 1 until they open it. False when the room does not open for them or has nothing to mark.
 */
export async function markRoom(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	read: boolean,
	now = new Date()
): Promise<boolean> {
	if (!isRoomId(roomId)) return false;
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok) return false;
	if (read) {
		const top = await db
			.prepare(`SELECT MAX(id) AS id FROM chat_messages WHERE room_id = ?`)
			.bind(a.roomId)
			.first<{ id: number | null }>();
		if (!top?.id) return false;
		await markRead(db, v, a, top.id, now);
		return true;
	}
	const last = await db
		.prepare(
			`SELECT MAX(id) AS id FROM chat_messages
			 WHERE room_id = ?1 AND author != ?2 AND reply_to IS NULL
			   AND taken_down_at IS NULL AND hidden_at IS NULL`
		)
		.bind(a.roomId, v.key)
		.first<{ id: number | null }>();
	if (!last?.id) return false;
	await db
		.prepare(
			`INSERT INTO chat_reads (room_id, person, last_id, at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (room_id, person) DO UPDATE SET last_id = MIN(last_id, ?3), at = ?4`
		)
		.bind(a.roomId, v.key, last.id - 1, now.toISOString())
		.run();
	return true;
}

/** The viewer's draft for one room ('' when none). Read only after the room's own door said yes. */
export async function draftFor(db: D1Database, v: ChatViewer, a: OkAccess): Promise<string> {
	if (!v.key) return '';
	const r = await db
		.prepare(`SELECT body FROM chat_drafts WHERE person = ? AND room_id = ?`)
		.bind(v.key, a.roomId)
		.first<{ body: string }>();
	return r?.body ?? '';
}

/** Keep (or empty) the viewer's draft for a room they may post in. Never a message, never shown to anyone else. */
export async function saveDraft(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	raw: unknown,
	now = new Date()
): Promise<boolean> {
	if (!isRoomId(roomId) || typeof raw !== 'string') return false;
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || !a.mayPost) return false;
	const body = [...raw].slice(0, MAX_DRAFT).join('');
	await db
		.prepare(
			`INSERT INTO chat_drafts (person, room_id, body, updated_at) VALUES (?1, ?2, ?3, ?4)
			 ON CONFLICT (person, room_id) DO UPDATE SET body = ?3, updated_at = ?4`
		)
		.bind(v.key, a.roomId, body, now.toISOString())
		.run();
	return true;
}

/** The viewer's favourite GIFs, newest first. */
export async function gifFavs(db: D1Database, v: ChatViewer): Promise<string[]> {
	if (!v.key) return [];
	const { results } = await db
		.prepare(
			`SELECT ref FROM chat_gif_favs WHERE person = ? AND removed_at IS NULL ORDER BY added_at DESC LIMIT 60`
		)
		.bind(v.key)
		.all<{ ref: string }>();
	return results.map((r) => r.ref).filter(isFavRef);
}

/** Star or unstar a GIF. Taken back keeps its row (`removed_at`); starring again brings it back. */
export async function setGifFav(
	db: D1Database,
	v: ChatViewer,
	ref: unknown,
	on: boolean,
	now = new Date()
): Promise<boolean> {
	if (!v.key || !isFavRef(ref) || !(await chatAvailable(db, v))) return false;
	const at = now.toISOString();
	await db
		.prepare(
			on
				? `INSERT INTO chat_gif_favs (person, ref, added_at) VALUES (?1, ?2, ?3)
				   ON CONFLICT (person, ref) DO UPDATE SET added_at = ?3, removed_at = NULL`
				: `UPDATE chat_gif_favs SET removed_at = ?3 WHERE person = ?1 AND ref = ?2 AND removed_at IS NULL`
		)
		.bind(v.key, ref, at)
		.run();
	return true;
}

/** The viewer's most used emoji (picker and reactions), most used first: "Frequently used". */
export async function frequentEmoji(db: D1Database, v: ChatViewer): Promise<string[]> {
	if (!v.key) return [];
	const { results } = await db
		.prepare(
			`SELECT emoji FROM chat_emoji_recent WHERE person = ? ORDER BY uses DESC, used_at DESC LIMIT ?`
		)
		.bind(v.key, MAX_RECENT)
		.all<{ emoji: string }>();
	return results.map((r) => r.emoji);
}

/** One of the viewer's own chat pictures for the + sheet: served by `chatPicture` like any other. */
export interface RecentPicture {
	id: string;
	url: string;
	width: number;
	height: number;
	alt: string;
}

/**
 * The viewer's own recent chat pictures (shown messages only, rooms they can still open), newest
 * first. Never anyone else's: the + sheet offers only what the person posted themselves.
 */
export async function myRecentPictures(
	db: D1Database,
	v: ChatViewer,
	limit = 12
): Promise<RecentPicture[]> {
	if (!v.key || !(await chatAvailable(db, v))) return [];
	const { results } = await db
		.prepare(
			`SELECT p.id, p.room_id, p.width, p.height, p.alt FROM chat_pictures p
			 JOIN chat_messages m ON m.id = p.message_id
			 WHERE p.created_by = ? AND m.taken_down_at IS NULL AND m.hidden_at IS NULL
			 ORDER BY p.created_at DESC LIMIT ?`
		)
		.bind(v.key, limit * 2)
		.all<{ id: string; room_id: string; width: number; height: number; alt: string }>();
	const open = new Map<string, boolean>();
	const out: RecentPicture[] = [];
	for (const r of results) {
		if (!open.has(r.room_id)) open.set(r.room_id, (await accessForRoom(db, v, r.room_id)).ok);
		if (!open.get(r.room_id)) continue;
		out.push({ id: r.id, url: pictureUrl(r.id), width: r.width, height: r.height, alt: r.alt });
		if (out.length >= limit) break;
	}
	return out;
}

/**
 * Move a custom room up or down the rail (Settings, Rooms). Only someone who may manage that room;
 * the order is shared, so it is audited. Every room keeps its place; two neighbours swap.
 */
export async function moveRoom(
	db: D1Database,
	v: ChatViewer,
	roomId: unknown,
	dir: 'up' | 'down'
): Promise<boolean> {
	if (typeof roomId !== 'string' || !/^room:/.test(roomId) || !isRoomId(roomId)) return false;
	const a = await accessForRoom(db, v, roomId);
	if (!a.ok || !mayManageRoom(v.roles, a.team)) return false;
	const { results } = await db
		.prepare(
			`SELECT id FROM chat_rooms WHERE kind = 'custom' AND archived_at IS NULL ORDER BY sort, title COLLATE NOCASE`
		)
		.all<{ id: string }>();
	const ids = results.map((r) => r.id);
	const i = ids.indexOf(roomId);
	const j = dir === 'up' ? i - 1 : i + 1;
	if (i < 0 || j < 0 || j >= ids.length) return false;
	[ids[i], ids[j]] = [ids[j], ids[i]];
	await db.batch(
		ids.map((id, n) => db.prepare(`UPDATE chat_rooms SET sort = ? WHERE id = ?`).bind(n * 10, id))
	);
	await audit(db, v.key, 'chat.room.order', { room: roomId, dir });
	return true;
}

/** A hidden message for Settings, Moderation: room, first name, when, a few words (`chat.oversee`). */
export interface HiddenItem {
	id: number;
	room: string;
	who: string;
	at: string;
	words: string;
}

/**
 * The Moderation section's numbers: open reports (`chat.moderate`) and hidden messages. Words of a
 * hidden message only for `chat.oversee`, as in the room; the oversight page has the full record.
 */
export async function moderationSummary(
	db: D1Database,
	v: ChatViewer
): Promise<{ reports: number; hidden: HiddenItem[] } | null> {
	if (!can(v.roles, 'chat.moderate') || !(await chatAvailable(db, v))) return null;
	const reports = (await reportsForQueue(db, v)).length;
	const { results } = await db
		.prepare(
			`SELECT m.id, m.author, m.body, m.hidden_at AS at, r.id AS rid, r.kind, r.team, r.title
			 FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id
			 WHERE m.hidden_at IS NOT NULL AND r.kind != 'dm' ORDER BY m.hidden_at DESC LIMIT 20`
		)
		.all<{
			id: number;
			author: string;
			body: string;
			at: string;
			rid: string;
			kind: string;
			team: TeamId | null;
			title: string;
		}>();
	const oversee = can(v.roles, 'chat.oversee');
	return {
		reports,
		hidden: results.map((r) => ({
			id: r.id,
			room: roomLabel({ kind: r.kind, team: r.team, title: r.title }),
			who: firstNameOf(r.author),
			at: r.at,
			words: oversee ? snippetOf(plainWords(r.body), 80) : ''
		}))
	};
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
	now = new Date(),
	shelf: readonly AutoRoom[] = SHELVED_ROOMS
): Promise<CrewLink[]> {
	try {
		if (shelf.includes('sunday')) return [];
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

// ---------- step 4: search, reports and the leaders' oversight view ----------
//
// Search (docs/SEARCH.md "Chat messages"): `chatIndexRows` hands the indexer every shown message
// (never a taken-down or hidden one, nothing while teamChat is off), and `chatSearchTokens` gives
// a searcher one `chat:<room>` audience token per room they may open right now, worked out by
// `readableAmong`, which runs the same doors as `accessForRoom` in a few queries. A Sunday crew
// is read from the mirror at search time, so the tokens follow the rota exactly; no audience
// string has to describe a derived membership. A spec holds the two paths equal.

interface KnownRoom {
	id: string;
	kind: string;
	team: string | null;
	title: string;
	subject_kind: string | null;
	subject_id: string | null;
	archived_at: string | null;
	/** Who made it: an ask thread's asker (the one person besides leaders who may read it). */
	created_by?: string;
	/** A 1:1 direct message's pair key (null for a group DM and every other room). */
	dm_key?: string | null;
}

const ROOM_COLS = `id, kind, team, title, subject_kind, subject_id, archived_at, created_by, dm_key`;

/**
 * Which of these rooms the viewer may open, with what. The same answer `accessForRoom` gives each
 * one (team, Leaders and custom rooms by their resolvers, Sunday rooms by the mirror's crew and
 * phase, threads by the thing they are about), in at most four queries for any number of rooms.
 */
async function readableAmong(
	db: D1Database,
	v: ChatViewer,
	gate: Gate,
	rooms: readonly KnownRoom[],
	now: Date,
	// Direct messages are only ever their members' (search). Oversight and the report queue pass
	// false, so a leader who is a member still never sees a DM there.
	opts: { dm?: boolean } = {}
): Promise<Map<string, OkAccess>> {
	const out = new Map<string, OkAccess>();
	const dmIds =
		opts.dm !== false && dmViewer(v, gate)
			? rooms.filter((r) => isDmRoomId(r.id) && r.kind === 'dm').map((r) => r.id)
			: [];
	const [dmLive, minors] = dmIds.length
		? await Promise.all([dmMembers(db, dmIds), chatMinorsNow(db)])
		: [new Map<string, string[]>(), new Map()];
	const sundays = rooms.filter((r) => r.id.startsWith('sunday:')).map((r) => r.id);
	const subjects = (kind: ThreadKind) =>
		rooms
			.filter((r) => r.id.startsWith(`thread:${kind}:`))
			.map((r) => r.id.slice(`thread:${kind}:`.length))
			.filter(isSubjectId);
	const shootIds = subjects('shoot');
	const eventIds = subjects('event');
	const anyJob = gate.hub && rooms.some((r) => r.id.startsWith('job:'));
	const anyFirst = gate.hub && rooms.some((r) => r.id.startsWith('first:'));
	const [jobWords, firsts] = await Promise.all([
		anyJob ? jobWordsOf(db, v.rota) : Promise.resolve({}),
		anyFirst ? firstRooms(db, todayIso(now)) : Promise.resolve([] as FirstFacts[])
	]);
	const [facts, shoots, events] = await Promise.all([
		sundays.length ? crewFactsMany(db, sundays, now) : new Map<string, CrewFacts>(),
		shootIds.length
			? db
					.prepare(`SELECT id, status FROM shoots WHERE id IN (SELECT value FROM json_each(?))`)
					.bind(JSON.stringify(shootIds))
					.all<{ id: string; status: string }>()
					.then((r) => new Map(r.results.map((x) => [x.id, x])))
			: new Map<string, { id: string; status: string }>(),
		eventIds.length
			? db
					.prepare(
						`SELECT id, team, draft, status FROM events WHERE id IN (SELECT value FROM json_each(?))`
					)
					.bind(JSON.stringify(eventIds))
					.all<{ id: string; team: string; draft: number; status: string }>()
					.then((r) => new Map(r.results.map((x) => [x.id, x])))
			: new Map<string, { id: string; team: string; draft: number; status: string }>()
	]);
	const eventJobs = await eventRoleJobs(db, eventIds);
	for (const r of rooms) {
		let a: RoomAccess = no('missing');
		if (!isRoomId(r.id)) continue;
		if (r.id.startsWith('thread:')) {
			const [, kind, id] = r.id.split(':');
			if (!isThreadKind(kind) || !isSubjectId(id)) continue;
			let open: boolean | null = null;
			if (kind === 'shoot') {
				const s = shoots.get(id);
				if (s && mayReadShootThread(v.roles)) open = s.status !== 'archived';
			} else {
				const e = events.get(id);
				const team = e?.team as Parameters<typeof mayReadEventThread>[1]['team'];
				const roles = eventJobs.get(id) ?? [];
				if (e && mayReadEventThread(v.roles, { team, draft: !!e.draft, roles }, gate.youthOn))
					open = e.status !== 'archived';
			}
			if (open !== null)
				a = grant(
					v,
					{ id: r.id, kind: 'thread', subject: { kind, id }, title: `${kind}:${id}` },
					open
				);
		} else if (r.id.startsWith('team:')) a = teamRoom(v, r.id, r.id.slice(5) as TeamId, gate);
		else if (leadersRoomTeam(r.id)) a = leadersRoom(v, gate, r.id);
		else if (r.id.startsWith('sunday:')) a = sundayRoom(v, facts.get(r.id) ?? null);
		else if (r.id.startsWith('ask:')) a = askRoom(v, r.id, r);
		else if (r.id.startsWith('hub:')) a = hubRoom(v, r.id, gate);
		else if (r.id.startsWith('job:')) a = jobRoom(v, r.id, gate, jobWords);
		else if (r.id.startsWith('first:'))
			a = firstRoom(v, firsts.find((f) => f.roomId === r.id) ?? null, gate);
		else if (isDmRoomId(r.id)) {
			if (!dmIds.includes(r.id)) continue;
			const members = dmLive.get(r.id) ?? [];
			const minorOther = members.some((p) => p !== v.key && minors.has(minorKey(p)));
			a = dmRoom(v, r.id, r, members, gate, minorOther);
		} else if (r.kind === 'custom') a = customRoom(v, r.id, r, gate);
		if (a.ok) out.set(r.id, r.archived_at ? { ...a, mayPost: false, pin: false } : a);
	}
	return out;
}

/** Rooms that hold at least one message the team can still see. */
async function roomsWithShownMessages(db: D1Database): Promise<KnownRoom[]> {
	const { results } = await db
		.prepare(
			`SELECT ${ROOM_COLS} FROM chat_rooms r
			 WHERE EXISTS (SELECT 1 FROM chat_messages m
			               WHERE m.room_id = r.id AND m.taken_down_at IS NULL AND m.hidden_at IS NULL)`
		)
		.all<KnownRoom>();
	return results;
}

/** The rooms whose messages this person may find in search, by `readableAmong`. */
export async function searchableRooms(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<string[]> {
	const gate = await entry(db, v);
	if (typeof gate === 'string') return [];
	return [...(await readableAmong(db, v, gate, await roomsWithShownMessages(db), now)).keys()];
}

/**
 * The audience tokens search gives this person: `chat:on` while chat is open to them at all (the
 * Chat screens in search wear it), and `chat:<room>` for every room they may open right now.
 * Empty while teamChat is off, for a young person while chatMinors is off, and for anyone without
 * `chat.read`. Never throws: a broken read means no chat in this search, never more.
 */
export async function chatSearchTokens(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<string[]> {
	try {
		const gate = await entry(db, v);
		if (typeof gate === 'string') return [];
		const ids = await readableAmong(db, v, gate, await roomsWithShownMessages(db), now);
		return ['chat:on', ...[...ids.keys()].map((id) => `chat:${id}`)];
	} catch (e) {
		console.error('chat search tokens failed', e);
		return [];
	}
}

/** The words a room goes by in search, the queue and the oversight list. */
function roomTitleOf(r: KnownRoom, subjectTitle?: string): string {
	if (r.kind === 'thread') {
		const what = r.subject_kind === 'event' ? 'Event' : 'Shoot';
		return subjectTitle ? `${what}: ${subjectTitle}` : what;
	}
	if (r.kind === 'ask') {
		const who = r.created_by && !r.created_by.startsWith('guest:') ? r.created_by : '';
		return `${ASK_LABEL}: ${firstNameOf(who)}`;
	}
	// Never the members' names: the index row is the same for every member.
	if (r.kind === 'dm') return DM_LABEL;
	const team = (ROOM_TEAMS as readonly string[]).includes(r.team ?? '') ? (r.team as TeamId) : null;
	return roomLabel({ kind: r.kind, team, title: r.title });
}

const placeOf = (r: KnownRoom) =>
	placeWords({
		kind: r.kind,
		team: (ROOM_TEAMS as readonly string[]).includes(r.team ?? '') ? (r.team as TeamId) : null,
		title: r.kind === 'thread' ? `${r.subject_kind ?? 'shoot'}:` : r.title
	});

/** Where one message opens: its room (and reply thread), or the shoot or event a thread hangs on. */
export function messageHref(room: string, id: number, root: number | null): string {
	if (room.startsWith('thread:')) {
		const [, kind, subject] = room.split(':');
		return `/my/${kind === 'event' ? 'events' : 'shoots'}?open=${encodeURIComponent(subject ?? '')}`;
	}
	return mentionHref({ room, id, root });
}

async function subjectTitles(db: D1Database, rooms: readonly KnownRoom[]) {
	const ids = (kind: string) =>
		rooms.filter((r) => r.subject_kind === kind && r.subject_id).map((r) => r.subject_id!);
	const read = async (table: 'shoots' | 'events', list: string[]) =>
		list.length
			? (
					await db
						.prepare(`SELECT id, title FROM ${table} WHERE id IN (SELECT value FROM json_each(?))`)
						.bind(JSON.stringify(list))
						.all<{ id: string; title: string }>()
				).results
			: [];
	const [s, e] = await Promise.all([read('shoots', ids('shoot')), read('events', ids('event'))]);
	return new Map<string, string>([
		...s.map((x) => [`shoot:${x.id}`, x.title] as const),
		...e.map((x) => [`event:${x.id}`, x.title] as const)
	]);
}

export interface ChatIndexRow {
	id: number;
	room: string;
	/** The room's words: "AV", "Leaders", "Traditional, 6 Dec", "Shoot: Christmas market". */
	title: string;
	/** "in AV", "in the Sunday crew room": the place words, never a person. */
	place: string;
	body: string;
	at: string;
	href: string;
}

/** The most messages the index keeps (newest first): enough for years of a church team. */
const INDEX_MAX = 5000;

/**
 * Every message the team can still see, for the search indexer, newest first. Nothing while the
 * switch is off; never a taken-down or hidden message; never the writer.
 */
export async function chatIndexRows(db: D1Database): Promise<ChatIndexRow[]> {
	if (!(await getHubSettings(db)).teamChat) return [];
	const { results } = await db
		.prepare(
			`SELECT m.id, m.room_id, m.body, m.at, m.reply_to,
			        r.kind, r.team, r.title, r.subject_kind, r.subject_id, r.archived_at, r.created_by
			 FROM chat_messages m JOIN chat_rooms r ON r.id = m.room_id
			 WHERE m.taken_down_at IS NULL AND m.hidden_at IS NULL AND m.body != '' AND m.room_id != 'hub:prayer'
			 ORDER BY m.id DESC LIMIT ?`
		)
		.bind(INDEX_MAX)
		.all<{
			id: number;
			room_id: string;
			body: string;
			at: string;
			reply_to: number | null;
			kind: string;
			team: string | null;
			title: string;
			subject_kind: string | null;
			subject_id: string | null;
			archived_at: string | null;
			created_by: string;
		}>();
	const rooms = new Map<string, KnownRoom>();
	for (const m of results)
		if (!rooms.has(m.room_id))
			rooms.set(m.room_id, {
				id: m.room_id,
				kind: m.kind,
				team: m.team,
				title: m.title,
				subject_kind: m.subject_kind,
				subject_id: m.subject_id,
				archived_at: m.archived_at,
				created_by: m.created_by
			});
	const titles = await subjectTitles(db, [...rooms.values()]);
	return results.map((m) => {
		const r = rooms.get(m.room_id)!;
		return {
			id: m.id,
			room: m.room_id,
			title: roomTitleOf(r, titles.get(`${r.subject_kind}:${r.subject_id}`)),
			place: placeOf(r),
			body: m.body,
			at: m.at,
			href: messageHref(m.room_id, m.id, m.reply_to)
		};
	});
}

export interface ChatFileIndexRow {
	/** The file's own id: the unit is `chat:<message>:<file>`. */
	id: string;
	message: number;
	room: string;
	title: string;
	place: string;
	/** The file's name as stored (already cleaned of any path). */
	name: string;
	kind: string;
	at: string;
	href: string;
}

/**
 * Every file name on a message the team can still see (build E, docs/SEARCH.md "Chat messages"):
 * never an archived file, a file on a taken-down or hidden message, one not yet sent, a voice
 * message (its name is made up) or anything in #prayer; never the uploader. The name only: file
 * contents and a voice transcript are never indexed. Nothing while teamChat is off.
 */
export async function chatFileIndexRows(db: D1Database): Promise<ChatFileIndexRow[]> {
	if (!(await getHubSettings(db)).teamChat) return [];
	const { results } = await db
		.prepare(
			`SELECT f.id, f.name, f.kind, f.created_at, m.id AS message_id, m.room_id, m.reply_to,
			        r.kind AS room_kind, r.team, r.title, r.subject_kind, r.subject_id, r.archived_at, r.created_by
			 FROM chat_files f
			 JOIN chat_messages m ON m.id = f.message_id
			 JOIN chat_rooms r ON r.id = m.room_id
			 WHERE f.archived_at IS NULL AND f.kind != 'voice' AND f.name != ''
			   AND m.taken_down_at IS NULL AND m.hidden_at IS NULL AND m.room_id != 'hub:prayer'
			 ORDER BY f.created_at DESC LIMIT ?`
		)
		.bind(INDEX_MAX)
		.all<{
			id: string;
			name: string;
			kind: string;
			created_at: string;
			message_id: number;
			room_id: string;
			reply_to: number | null;
			room_kind: string;
			team: string | null;
			title: string;
			subject_kind: string | null;
			subject_id: string | null;
			archived_at: string | null;
			created_by: string;
		}>();
	const rooms = new Map<string, KnownRoom>();
	for (const f of results)
		if (!rooms.has(f.room_id))
			rooms.set(f.room_id, {
				id: f.room_id,
				kind: f.room_kind,
				team: f.team,
				title: f.title,
				subject_kind: f.subject_kind,
				subject_id: f.subject_id,
				archived_at: f.archived_at,
				created_by: f.created_by
			});
	const titles = await subjectTitles(db, [...rooms.values()]);
	return results.map((f) => {
		const r = rooms.get(f.room_id)!;
		return {
			id: f.id,
			message: f.message_id,
			room: f.room_id,
			title: roomTitleOf(r, titles.get(`${r.subject_kind}:${r.subject_id}`)),
			place: placeOf(r),
			name: f.name,
			kind: f.kind,
			at: f.created_at,
			href: messageHref(f.room_id, f.message_id, f.reply_to)
		};
	});
}

/** What makes the chat index stale besides its trigger topic: the switch itself. */
export async function chatIndexStamp(db: D1Database): Promise<string> {
	return (await getHubSettings(db)).teamChat ? 'on' : 'off';
}

// ---------- reports ----------

/**
 * "Report to the leaders": anyone who can read the room reports someone else's shown message,
 * with an optional reason. ONE guarded insert holds the daily limit (rolling 24 hours). A second
 * report of the same message by the same person while one is open is a calm "already". Nothing
 * reaches the writer or the room: no counter bump, no notice, no email, no push.
 */
export async function reportMessage(
	db: D1Database,
	v: ChatViewer,
	messageId: number,
	rawReason: unknown,
	now = new Date()
): Promise<ReportOutcome> {
	if (!Number.isSafeInteger(messageId) || messageId <= 0) return { ok: false, reason: 'gone' };
	const m = await db
		.prepare(`SELECT room_id, author, taken_down_at, hidden_at FROM chat_messages WHERE id = ?`)
		.bind(messageId)
		.first<{
			room_id: string;
			author: string;
			taken_down_at: string | null;
			hidden_at: string | null;
		}>();
	if (!m || m.taken_down_at || m.hidden_at) return { ok: false, reason: 'gone' };
	if (!(await accessForRoom(db, v, m.room_id, now)).ok) return { ok: false, reason: 'gone' };
	if (m.author === v.key) return { ok: false, reason: 'own' };
	const open = await db
		.prepare(
			`SELECT id FROM chat_reports WHERE message_id = ? AND reporter = ? AND resolved_at IS NULL`
		)
		.bind(messageId, v.key)
		.first<{ id: number }>();
	if (open) return { ok: true, already: true };
	const since = new Date(now.getTime() - 24 * 3600_000).toISOString();
	const r = await db
		.prepare(
			`INSERT INTO chat_reports (message_id, reporter, reason, at)
			 SELECT ?1, ?2, ?3, ?4
			 WHERE (SELECT COUNT(*) FROM chat_reports WHERE reporter = ?2 AND at > ?5) < ?6`
		)
		.bind(messageId, v.key, cleanReason(rawReason), now.toISOString(), since, MAX_REPORTS_PER_DAY)
		.run();
	if (!r.meta?.changes) return { ok: false, reason: 'limit' };
	await audit(db, v.key, 'chat.report', {
		report: Number(r.meta.last_row_id),
		message: messageId,
		room: m.room_id
	});
	return { ok: true, already: false };
}

export interface ChatReportItem {
	/** The report's id. */
	id: string;
	messageId: number;
	room: string;
	/** The room's words ("AV", "Shoot: Christmas market") and its place words ("in AV"). */
	roomTitle: string;
	place: string;
	/** The message's words: leaders only (`chat.oversee` reads taken-down and hidden words too). */
	words: string;
	state: MessageState;
	/** The optional reason, as typed. */
	reason: string;
	/** The reporter's first name: leaders only, never the writer or the team. */
	from: string;
	at: string;
	/** Where it opens; '' for a direct message (leaders cannot open those). */
	href: string;
	/** A direct message only: the writer's first name and up to 3 messages before it. */
	writer?: string;
	before?: { who: string; words: string; at: string }[];
}

/**
 * Up to DM_REPORT_CONTEXT shown messages before a reported direct message, oldest first. The
 * report decision is the ONLY place leaders read any of a direct message; never the whole thread.
 */
async function dmContext(
	db: D1Database,
	roomId: string,
	messageId: number
): Promise<{ who: string; words: string; at: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT author, body, at FROM chat_messages
			 WHERE room_id = ? AND id < ? AND taken_down_at IS NULL AND hidden_at IS NULL
			 ORDER BY id DESC LIMIT ?`
		)
		.bind(roomId, messageId, DM_REPORT_CONTEXT)
		.all<{ author: string; body: string; at: string }>();
	return results.reverse().map((m) => ({ who: firstNameOf(m.author), words: m.body, at: m.at }));
}

/**
 * Open reports for the "Needs you" queue: one row each, oldest first, for `chat.moderate` while
 * chat is on, in rooms this leader may open. Never throws (the queue must draw).
 */
export async function reportsForQueue(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<ChatReportItem[]> {
	try {
		if (!can(v.roles, 'chat.moderate')) return [];
		const gate = await entry(db, v);
		if (typeof gate === 'string') return [];
		const { results } = await db
			.prepare(
				`SELECT p.id AS report_id, p.reason, p.at, p.reporter, m.id AS message_id, m.body, m.author,
				        m.reply_to, m.taken_down_at, m.hidden_at, r.id, r.kind, r.team, r.title,
				        r.subject_kind, r.subject_id, r.archived_at, r.created_by
				 FROM chat_reports p
				 JOIN chat_messages m ON m.id = p.message_id
				 JOIN chat_rooms r ON r.id = m.room_id
				 WHERE p.resolved_at IS NULL ORDER BY p.at LIMIT 50`
			)
			.all<
				KnownRoom & {
					report_id: number;
					reason: string;
					at: string;
					reporter: string;
					message_id: number;
					body: string;
					author: string;
					reply_to: number | null;
					taken_down_at: string | null;
					hidden_at: string | null;
				}
			>();
		if (!results.length) return [];
		const rooms = new Map<string, KnownRoom>();
		for (const x of results)
			if (!rooms.has(x.id))
				rooms.set(x.id, {
					id: x.id,
					kind: x.kind,
					team: x.team,
					title: x.title,
					subject_kind: x.subject_kind,
					subject_id: x.subject_id,
					archived_at: x.archived_at,
					created_by: x.created_by
				});
		const [readable, titles] = await Promise.all([
			readableAmong(db, v, gate, [...rooms.values()], now, { dm: false }),
			subjectTitles(db, [...rooms.values()])
		]);
		const out: ChatReportItem[] = [];
		for (const x of results) {
			const room = x.id;
			// A reported direct message: leaders see the message and up to 3 before it, here only.
			if (x.kind === 'dm') {
				out.push({
					id: String(x.report_id),
					messageId: x.message_id,
					room,
					roomTitle: DM_LABEL,
					place: 'in a direct message',
					words: x.body,
					state: x.hidden_at ? 'hidden' : x.taken_down_at ? 'down' : 'shown',
					reason: x.reason,
					from: firstNameOf(x.reporter),
					at: x.at,
					href: '',
					writer: firstNameOf(x.author),
					before: await dmContext(db, room, x.message_id)
				});
				continue;
			}
			if (!readable.has(room)) continue;
			const r = rooms.get(room)!;
			out.push({
				id: String(x.report_id),
				messageId: x.message_id,
				room,
				roomTitle: roomTitleOf(r, titles.get(`${r.subject_kind}:${r.subject_id}`)),
				place: placeOf(r),
				words: x.body,
				state: x.hidden_at ? 'hidden' : x.taken_down_at ? 'down' : 'shown',
				reason: x.reason,
				from: firstNameOf(x.reporter),
				at: x.at,
				href: messageHref(room, x.message_id, x.reply_to)
			});
		}
		return out;
	} catch (e) {
		console.error('chat reports for the queue failed', e);
		return [];
	}
}

export type ReportDecision = 'hide' | 'keep';

/**
 * A leader settles a report: Hide the message (the existing `setHidden`) or Keep it. Either way
 * every open report on that message is closed with the decision, so one message is one decision.
 * Nothing is deleted, nobody is told, the audit row holds ids only.
 */
export async function settleReport(
	db: D1Database,
	v: ChatViewer,
	reportId: number,
	decision: ReportDecision,
	now = new Date()
): Promise<ChangeOutcome> {
	if (!can(v.roles, 'chat.moderate')) return { ok: false };
	if (decision !== 'hide' && decision !== 'keep') return { ok: false };
	if (!Number.isSafeInteger(reportId) || reportId <= 0) return { ok: false };
	const p = await db
		.prepare(`SELECT message_id FROM chat_reports WHERE id = ? AND resolved_at IS NULL`)
		.bind(reportId)
		.first<{ message_id: number }>();
	if (!p) return { ok: false };
	const roomId = await roomOf(db, p.message_id);
	if (!roomId) return { ok: false };
	// A direct message: leaders cannot open it, so the open report itself is the permission, for
	// this one message only. Everything else asks the room's own door as before.
	const dm = isDmRoomId(roomId);
	if (dm) {
		if (typeof (await entry(db, v)) === 'string') return { ok: false };
	} else if (!(await accessForRoom(db, v, roomId, now)).ok) return { ok: false };
	let rev = 0;
	if (decision === 'hide' && dm) {
		const h = await db
			.prepare(
				`UPDATE chat_messages SET hidden_at = ?, hidden_by = ? WHERE id = ? AND hidden_at IS NULL`
			)
			.bind(now.toISOString(), v.key, p.message_id)
			.run();
		if (h.meta?.changes) {
			await audit(db, v.key, 'chat.hide', { message: p.message_id, room: roomId });
			rev = await bump(db, roomId);
		}
	} else if (decision === 'hide') {
		const h = await setHidden(db, v, p.message_id, true, now);
		// Already hidden (or taken down by its writer) is fine: the report still closes.
		if (h.ok) rev = h.rev;
	}
	const r = await db
		.prepare(
			`UPDATE chat_reports SET resolved_at = ?, resolved_by = ?, outcome = ?
			 WHERE message_id = ? AND resolved_at IS NULL`
		)
		.bind(now.toISOString(), v.key, decision, p.message_id)
		.run();
	if (!r.meta?.changes) return { ok: false };
	await audit(db, v.key, `chat.report.${decision}`, {
		report: reportId,
		message: p.message_id,
		room: roomId
	});
	return { ok: true, roomId, rev };
}

// ---------- the leaders' oversight view ----------

export interface OversightRoom {
	id: string;
	kind: RoomKind;
	title: string;
	place: string;
	/** A Sunday crew room's phase; archived rooms stay readable here. */
	phase: CrewPhase | null;
	/** The room itself was archived (a custom room); its words stay. */
	archived: boolean;
	shown: number;
	down: number;
	hidden: number;
	reports: number;
	last: string | null;
	/** Someone under 18 could read this room. A neutral flag; never who. */
	young: boolean;
	href: string;
}

export interface OversightRecord {
	id: number;
	room: string;
	roomTitle: string;
	state: Exclude<MessageState, 'shown'>;
	words: string;
	at: string;
	/** When it was taken down or hidden. */
	when: string;
	href: string;
}

export interface Oversight {
	rooms: OversightRoom[];
	record: OversightRecord[];
	totals: { rooms: number; shown: number; down: number; hidden: number; reports: number };
	/** chatMinors: under-18s may be in rooms at all. */
	minorsIn: boolean;
	moderate: boolean;
}

/**
 * Every room a leader may open, with counts (never per person), open reports and whether someone
 * under 18 could read it, plus the record of taken-down and hidden messages. `chat.oversee` only,
 * null while chat is closed to them. Read only: the page's one write is Show again (`setHidden`).
 *
 * "Could read it": nobody while chatMinors is off; never the Leaders room; a Sunday room when an
 * under-18 is in its crew (from the mirror); any other room whenever an under-18 is on record,
 * because team membership is derived and a young person could be in any team.
 */
export async function oversight(
	db: D1Database,
	v: ChatViewer,
	now = new Date()
): Promise<Oversight | null> {
	if (!can(v.roles, 'chat.oversee')) return null;
	const gate = await entry(db, v);
	if (typeof gate === 'string') return null;
	const settings = await getHubSettings(db);
	// Never a direct message: they are private from leaders (counts and the record included).
	const { results: stored } = await db
		.prepare(`SELECT ${ROOM_COLS} FROM chat_rooms WHERE kind != 'dm'`)
		.all<KnownRoom>();
	const all = new Map(stored.map((r) => [r.id, r]));
	for (const t of ROOM_TEAMS) {
		const id = teamRoomId(t);
		if (!all.has(id))
			all.set(id, {
				id,
				kind: 'team',
				team: t,
				title: '',
				subject_kind: null,
				subject_id: null,
				archived_at: null
			});
	}
	for (const id of LEADERS_ROOMS)
		if (!all.has(id))
			all.set(id, {
				id,
				kind: 'leaders',
				team: null,
				title: '',
				subject_kind: null,
				subject_id: null,
				archived_at: null
			});
	const rooms = [...all.values()];
	const [readable, titles, counts, reports, minors, record] = await Promise.all([
		readableAmong(db, v, gate, rooms, now, { dm: false }),
		subjectTitles(db, rooms),
		db
			.prepare(
				`SELECT room_id,
				        SUM(CASE WHEN taken_down_at IS NULL AND hidden_at IS NULL THEN 1 ELSE 0 END) AS shown,
				        SUM(CASE WHEN taken_down_at IS NOT NULL AND hidden_at IS NULL THEN 1 ELSE 0 END) AS down,
				        SUM(CASE WHEN hidden_at IS NOT NULL THEN 1 ELSE 0 END) AS hidden,
				        MAX(at) AS last
				 FROM chat_messages GROUP BY room_id`
			)
			.all<{ room_id: string; shown: number; down: number; hidden: number; last: string }>(),
		db
			.prepare(
				`SELECT m.room_id, COUNT(*) AS n FROM chat_reports p
				 JOIN chat_messages m ON m.id = p.message_id
				 WHERE p.resolved_at IS NULL GROUP BY m.room_id`
			)
			.all<{ room_id: string; n: number }>(),
		settings.chatMinors ? chatMinorsNow(db) : Promise.resolve(new Map()),
		db
			.prepare(
				`SELECT id, room_id, body, at, reply_to, taken_down_at, hidden_at FROM chat_messages
				 WHERE taken_down_at IS NOT NULL OR hidden_at IS NOT NULL
				 ORDER BY COALESCE(hidden_at, taken_down_at) DESC, id DESC LIMIT 100`
			)
			.all<{
				id: number;
				room_id: string;
				body: string;
				at: string;
				reply_to: number | null;
				taken_down_at: string | null;
				hidden_at: string | null;
			}>()
	]);
	const count = new Map(counts.results.map((c) => [c.room_id, c]));
	const open = new Map(reports.results.map((r) => [r.room_id, Number(r.n) || 0]));
	const titleOf = (r: KnownRoom) => roomTitleOf(r, titles.get(`${r.subject_kind}:${r.subject_id}`));
	const out: OversightRoom[] = [];
	for (const r of rooms) {
		const a = readable.get(r.id);
		if (!a) continue;
		const c = count.get(r.id);
		const young =
			settings.chatMinors &&
			r.kind !== 'leaders' &&
			(a.crew
				? a.crew.crew.some((n) => minors.has(minorKey(n)))
				: r.kind === 'ask'
					? minors.has(minorKey(r.created_by ?? ''))
					: minors.size > 0);
		out.push({
			id: r.id,
			kind: a.kind,
			title: titleOf(r),
			place: placeOf(r),
			phase: a.crew?.phase ?? null,
			archived: !!r.archived_at,
			shown: Number(c?.shown) || 0,
			down: Number(c?.down) || 0,
			hidden: Number(c?.hidden) || 0,
			reports: open.get(r.id) ?? 0,
			last: c?.last ?? null,
			young,
			href: messageHref(r.id, 0, null).replace(/#m0$/, '')
		});
	}
	// Open reports first, then the busiest lately: a room order, never a ranking of people.
	out.sort(
		(x, y) =>
			Number(y.reports > 0) - Number(x.reports > 0) ||
			(y.last ?? '').localeCompare(x.last ?? '') ||
			x.title.localeCompare(y.title)
	);
	const rec: OversightRecord[] = [];
	for (const m of record.results) {
		const r = all.get(m.room_id);
		if (!r || !readable.has(m.room_id)) continue;
		rec.push({
			id: m.id,
			room: m.room_id,
			roomTitle: titleOf(r),
			state: m.hidden_at ? 'hidden' : 'down',
			words: m.body,
			at: m.at,
			when: (m.hidden_at ?? m.taken_down_at)!,
			href: messageHref(m.room_id, m.id, m.reply_to)
		});
	}
	const sum = (k: 'shown' | 'down' | 'hidden' | 'reports') => out.reduce((n, r) => n + r[k], 0);
	return {
		rooms: out,
		record: rec,
		totals: {
			rooms: out.length,
			shown: sum('shown'),
			down: sum('down'),
			hidden: sum('hidden'),
			reports: sum('reports')
		},
		minorsIn: settings.chatMinors,
		moderate: can(v.roles, 'chat.moderate')
	};
}
