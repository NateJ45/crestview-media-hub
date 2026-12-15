// Team chat, pure parts shared by the server module, the components and the tests: limits, how
// a message is cleaned and cut into text and links, who may be in a thread, and what a reader is
// shown. No bindings, no clock. Server side (D1, the only code that touches chat tables):
// src/lib/server/chat.ts. Plan: docs/CHAT-PLAN.md. docs/REFERENCE.md "Team chat".
//
// Never here: names or emails on the wire, `{@html}`, a second list of who may read a thread.
// A thread is readable by whoever can read the thing it is about, decided by that thing's own
// check (`shoots.read`, `readableTeams`, `mayEditEvent`).
import { HUB_AUTHOR, HUB_NAME, hubDef } from '#lib/chat-hub.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { safeHref } from '#lib/blocks/inline.js';
import type { ChatFileView } from '#lib/chat-attach.js';
import type { CardView, PollView } from '#lib/chat-poll.js';
import type { PreviewView } from '#lib/chat-preview.js';
import { mayEditEvent, readableTeams, onTeams } from '#lib/events.js';
import {
	activeTeamIds,
	DEFAULT_TEAM_LABELS,
	knownTeamIds,
	TEAM_LABELS,
	type TeamId
} from '#lib/teams.js';
import { onTeamNames, teamNameIn } from '#lib/team-names.js';
import { formatSpans, type RefView } from './chat-prefs.js';

// ---------- limits ----------

/** The longest message, in characters. */
export const MAX_BODY = 1000;
/** Messages one person may post in any 60 seconds, across every room. */
export const RATE_PER_MINUTE = 8;
export const RATE_WINDOW_MS = 60_000;
/** Messages a screen asks for at once. */
export const PAGE_SIZE = 60;
/** Older messages a scroll up asks for at once (chat parity package 2). */
export const HISTORY_PAGE = 50;
/** Messages either side of a linked message when the page loads around it. */
export const AROUND_SPAN = 25;
/** Rooms one forward may go to at once. */
export const FORWARD_MAX = 5;

// ---------- reports (step 4) ----------

/** Reports one person may send in a day (church time), across every room. */
export const MAX_REPORTS_PER_DAY = 10;
/** The longest reason, in characters. Optional. */
export const MAX_REASON = 300;

/** The optional reason, trimmed and cut; never a link or markup (drawn as plain text). */
export function cleanReason(raw: unknown): string {
	if (typeof raw !== 'string') return '';
	return raw
		.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '') // raw-ok: control characters, not a style
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, MAX_REASON);
}

export type ReportOutcome =
	{ ok: true; already: boolean } | { ok: false; reason: 'gone' | 'own' | 'limit' };

/** What the reporter is told. Calm words; never who else reported or what a leader decided. */
export const REPORT_WORDS = {
	sent: 'Sent to the leaders. Thank you for telling us.',
	already: 'You have already reported this one. The leaders have it.',
	gone: 'That message is not there any more.',
	own: 'You cannot report your own message. You can take it down instead.',
	limit: 'You have sent a lot of reports today. Tell a leader in person if it is urgent.'
} as const;

/** A short, plain cut of a message for a search result, a queue row or the oversight list. */
export function snippetOf(body: string, max = 140): string {
	const words = body
		.replace(/\[gif:[a-z0-9_]+\]/gi, ' GIF ')
		.replace(/\[giphy:[^\]\s]+\]/g, ' GIF ')
		.replace(/:(?=[a-z0-9_]*[a-z])[a-z0-9_]{2,24}:/gi, ' ');
	// A preview shows no bold, italic or code marks, and keeps a spoiler covered.
	const plain = formatSpans(words)
		.map((s) => (s.spoiler ? '(spoiler)' : s.v))
		.join('')
		.replace(/\s+/g, ' ')
		.trim();
	return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

// ---------- rooms ----------

/**
 * What a room is. `thread` (step 1) hangs on a shoot or event; `team` is made from a Team
 * (`team:av`); `leaders` is the coordinators' and admins' room; `custom` is a room a team lead
 * makes inside their team, or a leader makes for everyone (team null). `sunday` (step 3) is one
 * service's crew on one date (`sunday:2026-12-06:traditional`), made from the rota mirror. `ask`
 * (step 5) is one person's "Ask the leaders" thread (`ask:<12 hex>`, an opaque id, never a name):
 * the asker and every leader read it, never one leader alone.
 */
export const ROOM_KINDS = [
	'thread',
	'team',
	'custom',
	'sunday',
	'leaders',
	'ask',
	'dm',
	// Build C: rooms that make themselves (chat-hub.ts): hub rooms, job sub-rooms, First Sundays.
	'hub',
	'job',
	'first'
] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/**
 * Rooms that appear by themselves, shelved (Nathan, 2026-12-06: one channel per team, and a room
 * exists only because a leader made it). `sunday` is the derived Sunday crew rooms, `event` the
 * room each published event gets, `made` the hub, job and First Sunday rooms behind `chatHubRooms`.
 * A shelved kind is left off every list of rooms (the rail, Jump to, unread counts, the crew links
 * on This Sunday and home); its door (`accessForRoom`), data, switches and tests stay, so an old
 * link still opens. Taking a word out of this list brings that kind back.
 */
export type AutoRoom = 'sunday' | 'event' | 'made';
export const SHELVED_ROOMS: readonly AutoRoom[] = ['sunday', 'event', 'made'];
/** For a caller (a spec) that wants every list as it was before the shelf. */
export const NO_SHELF: readonly AutoRoom[] = [];

/** The teams that get a room of their own, in sidebar order. Youth only while its setting is on. */
// The list is live (slice 8): the four built-in teams, then any team made later that is not
// retired, in table order. It is changed in place so every importer sees the same array.
export const ROOM_TEAMS: TeamId[] = ['av', 'creative', 'worship', 'youth'];
onTeamNames(() => {
	const built = ['av', 'creative', 'worship', 'youth'];
	ROOM_TEAMS.splice(
		0,
		ROOM_TEAMS.length,
		...built,
		...activeTeamIds().filter((t) => !built.includes(t))
	);
});
export const teamRoomId = (team: TeamId) => `team:${team}`;
export const LEADERS_ROOM = 'leaders';
/**
 * The teams that have a Leaders room in chat, in rail order, with the words for each. Chat only:
 * `LEADER_TEAMS` (capabilities.ts) means "has a Leaders desk" and stays AV and Creative, while
 * Worship's leads (`mayLead(roles, 'worship')`) have a room too (Nathan, 2026-12-12).
 */
export const CHAT_LEADER_TEAMS = ['av', 'creative', 'worship'] as const;
export type ChatLeaderTeam = (typeof CHAT_LEADER_TEAMS)[number];
export const CHAT_LEADER_LABELS: Record<ChatLeaderTeam, string> = {
	av: 'AV',
	creative: 'Creative',
	worship: 'Worship'
};
const DEFAULT_CHAT_LEADER_LABELS = { ...CHAT_LEADER_LABELS };
onTeamNames((rows) => {
	for (const t of CHAT_LEADER_TEAMS)
		CHAT_LEADER_LABELS[t] = teamNameIn(rows, t) ?? DEFAULT_CHAT_LEADER_LABELS[t];
});
/**
 * One Leaders room per team (decision 7, docs/CREATIVE-SPLIT-PLAN.md): AV's keeps the old id, so
 * its history stays; every other team's is `leaders:<team>`.
 */
export const leadersRoomId = (team: ChatLeaderTeam) =>
	team === 'av' ? LEADERS_ROOM : `${LEADERS_ROOM}:${team}`;
export const LEADERS_ROOMS: readonly string[] = CHAT_LEADER_TEAMS.map(leadersRoomId);
/** The team a Leaders room is for, or null when the id is not a Leaders room. */
export const leadersRoomTeam = (id: string): ChatLeaderTeam | null =>
	CHAT_LEADER_TEAMS.find((t) => leadersRoomId(t) === id) ?? null;

/** A room id as the pages and the JSON door pass it. Anything else is refused before D1. */
export const isRoomId = (v: unknown): v is string =>
	typeof v === 'string' &&
	/^(team:(av|creative|worship|youth)|leaders(:[a-z]{2,16})?|room:[a-z0-9]{6,24}|ask:[a-f0-9]{12}|dm:[a-f0-9]{12}|thread:(shoot|event):[A-Za-z0-9_-]{1,64}|sunday:\d{4}-\d{2}-\d{2}:(traditional|contemporary|svc[0-9a-f]{6})|hub:[a-z-]{3,24}|job:(camera|sound|pro|stream|photo|video)|first:[a-f0-9]{12})$/.test(
		v
	);

/**
 * The teams whose rooms this person is in: their team roles (stored rows plus derived AV and
 * Creative). A pastor is in every team's room (Youth only while it is on), to read and post.
 */
export function chatTeamsOf(roles: readonly AnyRole[], youthOn: boolean): TeamId[] {
	const r = roles as readonly string[];
	const pastor = r.includes('pastor') && !r.includes('acting');
	return ROOM_TEAMS.filter(
		(t) =>
			(pastor || r.includes(`${t}:member`) || r.includes(`${t}:lead`)) && (t !== 'youth' || youthOn)
	);
}

/** A team's room (or a custom room inside a team): its members, and leaders who oversee every room. */
export function mayReadTeamRoom(
	roles: readonly AnyRole[],
	team: TeamId,
	youthOn: boolean
): boolean {
	if (team === 'youth' && !youthOn) return false;
	return chatTeamsOf(roles, youthOn).includes(team) || can(roles, 'chat.oversee');
}

/**
 * May this person make, pin in or archive rooms of `team` (null: an Everyone room)? Leaders
 * anywhere; a team lead only inside their own team. Never an Everyone room for a team lead.
 */
export function mayManageRoom(roles: readonly AnyRole[], team: TeamId | null): boolean {
	if (!can(roles, 'chat.rooms.manage')) return false;
	if (can(roles, 'chat.oversee')) return true;
	return team !== null && (roles as readonly string[]).includes(`${team}:lead`);
}

/** The longest name a custom room may have. */
export const MAX_ROOM_TITLE = 40;
/** Custom rooms one team (or Everyone) may hold at once. */
export const MAX_CUSTOM_ROOMS = 12;
/** Pins one room may hold. */
export const MAX_PINS = 10;

export function cleanRoomTitle(raw: unknown): string | null {
	const t = (typeof raw === 'string' ? raw : '')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001f\u007f]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if ([...t].length < 2 || [...t].length > MAX_ROOM_TITLE) return null;
	return t;
}

/** A team room's name: the team carries the word "team" because Jump to, notices and search show only this. */
const TEAM_ROOM_NAMES: Record<TeamId, string> = {
	av: 'AV team',
	creative: 'Creative team',
	worship: 'Worship team',
	youth: 'Youth team'
};
const DEFAULT_TEAM_ROOM_NAMES = { ...TEAM_ROOM_NAMES };
// A renamed team's room is "<name> team"; a team still on its code default keeps today's words.
onTeamNames((rows) => {
	for (const t of knownTeamIds()) {
		const n = teamNameIn(rows, t);
		TEAM_ROOM_NAMES[t] =
			n && n !== DEFAULT_TEAM_LABELS[t]
				? `${n} team`
				: (DEFAULT_TEAM_ROOM_NAMES[t] ?? `${n ?? t} team`);
	}
});

/** What a room is called in the sidebar and its header. */
export function roomLabel(r: {
	kind: string;
	team: TeamId | null;
	title: string;
	/** The room's id, or `roomId` (what an access object carries): a Leaders room is named from it. */
	id?: string;
	roomId?: string;
}): string {
	if (r.kind === 'team' && r.team) return TEAM_ROOM_NAMES[r.team];
	if (r.kind === 'leaders') {
		const team = leadersRoomTeam(r.id ?? r.roomId ?? LEADERS_ROOM);
		return team ? `${CHAT_LEADER_LABELS[team]} leaders` : 'Leaders';
	}
	if (r.kind === 'thread') return r.title.startsWith('shoot:') ? 'A shoot' : 'An event';
	if (r.kind === 'sunday') return r.title || 'Sunday crew';
	if (r.kind === 'ask') return r.title || ASK_LABEL;
	if (r.kind === 'dm') return r.title || DM_LABEL;
	if (r.kind === 'first') return 'first-sunday';
	return r.title || 'Room';
}

/**
 * The topic line a ready-made room shows while no leader has set one (the stored topic is empty):
 * a team room, a Leaders room. A stored topic always wins, and clearing it brings this back.
 * Under `MAX_TOPIC` characters; "All teams" has its topic stored by migration 0215 instead.
 */
const DEFAULT_TOPICS: Record<string, string> = {
	'team:av': 'Sundays in the booth: camera, sound, slides and stream. Swaps, questions and fixes.',
	'team:creative': 'Photo and video: shoots, edits, uploads and social posts.',
	'team:worship': 'Band and choir: setlists, rehearsals, parts and Sunday plans.',
	'team:youth': 'Learning the kit and serving on Sundays, with a leader alongside.',
	leaders: 'Rota gaps, new enquiries and plans for the AV team. Leaders only.',
	'leaders:creative': 'Shoot requests, enquiries and plans for the Creative team. Leaders only.',
	'leaders:worship': 'Setlists, the band rota and plans for the Worship team. Leaders only.'
};
export const defaultTopic = (roomId: string): string => DEFAULT_TOPICS[roomId] ?? '';

/**
 * Where a mention happened, in words a phone may show: from the room's kind and team only,
 * never a typed room name (a custom title could name someone). "in AV", "in a Creative room".
 */
export function placeWords(r: { kind: string; team: TeamId | null; title?: string }): string {
	if (r.kind === 'team' && r.team) return `in ${TEAM_LABELS[r.team]}`;
	if (r.kind === 'leaders') return 'in Leaders';
	if (r.kind === 'custom') {
		if (!r.team) return 'in a team room';
		const team = TEAM_LABELS[r.team];
		return `in ${/^[AEIOU]/.test(team) ? 'an' : 'a'} ${team} room`;
	}
	if (r.kind === 'sunday') return 'in the Sunday crew room';
	if (r.kind === 'ask') return 'in Ask the leaders';
	if (r.kind === 'dm') return 'in a direct message';
	if (r.kind === 'hub') return 'in a hub room';
	if (r.kind === 'job') return 'in a job room';
	if (r.kind === 'first') return 'in a First Sunday room';
	if (r.kind === 'thread')
		return (r.title ?? '').startsWith('event:') ? 'on an event' : 'on a shoot';
	return 'in the hub';
}

/** Who can read a room, in plain words, for its header and its welcome card. */
export function seenByWords(r: { kind: string; team: TeamId | null; roomId?: string }): string {
	if (r.kind === 'hub') return hubDef(r.roomId ?? '')?.seenBy ?? LEADERS_READ_WORDS;
	if (r.kind === 'leaders') return 'Only leaders can read this room.';
	if (r.kind === 'ask') return ASK_SEEN_BY;
	if (r.kind === 'dm') return DM_SEEN_BY;
	if (r.kind === 'job')
		return 'People trained or learning this job, and the leaders, can read this room.';
	if (r.kind === 'first')
		return 'The newcomer, their buddy and the leaders can read this room. It is open for their first two weeks.';
	if (r.kind === 'sunday') return 'The crew on this service and the leaders can read this room.';
	if (r.kind === 'team' && r.team)
		return `Everyone on the ${TEAM_LABELS[r.team]} team and the leaders can read this room.`;
	if (r.kind === 'custom' && r.team)
		return `The ${TEAM_LABELS[r.team]} team and the leaders can read this room.`;
	if (r.kind === 'custom') return 'Everyone on the team can read this room.';
	return LEADERS_READ_WORDS;
}

/** Three things to say first, for an empty room. Examples only: nothing is sent for the person. */
export function welcomePrompts(r: {
	kind: string;
	team: TeamId | null;
	roomId?: string;
}): string[] {
	if (r.kind === 'hub') return hubDef(r.roomId ?? '')?.prompts ?? [];
	if (r.kind === 'leaders')
		return [
			'Share what is coming up this month',
			'Ask who can follow up a new enquiry',
			'Note a gap on the rota'
		];
	if (r.kind === 'ask')
		return [
			'I have a question about Sunday',
			'Something has been on my mind',
			'I need a break from the rota for a while'
		];
	if (r.kind === 'dm') return ['Say hello', 'Ask a quick question', 'Say thanks for Sunday'];
	if (r.kind === 'job')
		return ['Share a tip for this job', 'Ask about a setting', 'What tripped you up last time?'];
	if (r.kind === 'first')
		return ['Welcome! Any questions before Sunday?', 'Where to meet on the day', 'How did it go?'];
	if (r.kind === 'sunday')
		return [
			'Running late?',
			"Who's bringing the spare cable?",
			'Anything to know before we start?'
		];
	if (r.roomId === 'room:allteams')
		return [
			'Say hello to the other teams',
			'Share news for everyone',
			'Ask a question any team can answer'
		];
	switch (r.team) {
		case 'av':
			return [
				'Ask who can swap this Sunday',
				'Share a fix for the stream',
				'Post a photo of the booth set up'
			];
		case 'creative':
			return [
				"Share this week's shoot plan",
				'Ask for feedback on an edit',
				'Post a picture for social'
			];
		case 'worship':
			return [
				"Share this Sunday's setlist",
				'Ask who can make rehearsal',
				'Post a chart or a recording'
			];
		case 'youth':
			return ['Share an idea for a post', 'Ask what to film next', 'Say hello'];
		default:
			return ['Say hello', 'Share what this room is for', 'Ask a quick question'];
	}
}

/**
 * What a welcome prompt puts in the message box. A prompt's label tells the person what to do
 * ("Share news for everyone"); sending that label as a message makes no sense, so a label that is
 * an instruction opens a draft to finish instead. A label that already reads as a message
 * ("Running late?") goes in as it is.
 */
const PROMPT_DRAFTS: Record<string, string> = {
	'Say hello to the other teams': 'Hi everyone, ',
	'Share news for everyone': 'News for everyone: ',
	'Ask a question any team can answer': 'Quick question for any team: ',
	'Say hello': 'Hi! ',
	'Ask a quick question': 'Quick question: ',
	'Say thanks for Sunday': 'Thanks for Sunday, ',
	'Share what this room is for': 'This room is for ',
	'Share what is coming up this month': 'Coming up this month: ',
	'Ask who can follow up a new enquiry': 'Can someone follow up a new enquiry? ',
	'Note a gap on the rota': 'Gap on the rota: ',
	'I have a question about Sunday': 'I have a question about Sunday: ',
	'Something has been on my mind': 'Something has been on my mind. ',
	'I need a break from the rota for a while': 'I need a break from the rota for a while. ',
	'Share a tip for this job': 'Tip: ',
	'Ask about a setting': 'Question about a setting: ',
	'Where to meet on the day': 'On the day, meet ',
	'Ask who can swap this Sunday': 'Can anyone swap with me this Sunday? ',
	'Share a fix for the stream': 'Fix for the stream: ',
	'Post a photo of the booth set up': 'Booth set up this week: ',
	"Share this week's shoot plan": "This week's shoot plan: ",
	'Ask for feedback on an edit': 'Could I get feedback on this edit? ',
	'Post a picture for social': 'For social: ',
	"Share this Sunday's setlist": "This Sunday's setlist: ",
	'Ask who can make rehearsal': 'Who can make rehearsal? ',
	'Post a chart or a recording': 'Chart / recording: ',
	'Share an idea for a post': 'Idea for a post: ',
	'Ask what to film next': 'What should we film next? ',
	'Pin the guide everyone should read first': 'Read this first: ',
	'Something from today’s reading that stayed with me':
		'Something from today’s reading that stayed with me: ',
	'Please pray for': 'Please pray for '
};

/** The words a welcome prompt puts in the message box: a draft to finish, never the bare label. */
export function promptDraft(label: string): string {
	return PROMPT_DRAFTS[label] ?? label;
}

// ---------- Ask the leaders (step 5) ----------

/** What the asker's own thread is called. */
export const ASK_LABEL = 'Ask the leaders';
/** The line at the top of an ask thread, for the asker and the leaders alike. */
export const ASK_SEEN_BY =
	'Only the leaders can read this. It goes to all of them, never to one alone.';
/** Ask threads a leader's rail lists at once (waiting ones first, then the newest). */
export const MAX_ASKS_LISTED = 40;
export const isAskRoomId = (v: unknown): v is string =>
	typeof v === 'string' && /^ask:[a-f0-9]{12}$/.test(v);

// ---------- direct messages and presence (2026-12-05) ----------

/** What a direct message is called when nothing better is known. */
export const DM_LABEL = 'Direct message';
/** The line at the top of a direct message: private from leaders, except a reported message. */
export const DM_SEEN_BY =
	'Only the people in this conversation can read it. Leaders cannot, unless someone reports a message.';
/** The most people in one direct message, the starter included. */
export const MAX_DM_PEOPLE = 10;
/** Messages before a reported one that leaders see with the report (never the whole thread). */
export const DM_REPORT_CONTEXT = 3;
export const isDmRoomId = (v: unknown): v is string =>
	typeof v === 'string' && /^dm:[a-f0-9]{12}$/.test(v);

/** Online, idle or offline. Never a time: no screen shows when someone was last seen. */
export type Presence = 'online' | 'idle' | 'offline';
export const PRESENCE_WORDS: Record<Presence, string> = {
	online: 'Online',
	idle: 'Idle',
	offline: 'Offline'
};
/** A heartbeat every minute while a hub tab is visible. */
export const HEARTBEAT_MS = 60_000;
/** No input for this long while the tab is open reads as idle. */
export const IDLE_MS = 10 * 60_000;
/** No heartbeat for this long reads as offline. */
export const OFFLINE_MS = 3 * 60_000;

/** Online, idle or offline from the stored times; invisible always reads as offline. */
export function presenceOf(
	row: { seen_at: string | null; active_at: string | null; invisible: number } | null | undefined,
	now: Date
): Presence {
	if (!row || row.invisible || !row.seen_at) return 'offline';
	const t = now.getTime();
	if (t - new Date(row.seen_at).getTime() > OFFLINE_MS) return 'offline';
	if (!row.active_at || t - new Date(row.active_at).getTime() > IDLE_MS) return 'idle';
	return 'online';
}

/** A group conversation's name: the other people's first names ("Pat, Jordan and Alex"). */
export function dmNameOf(others: readonly string[]): string {
	if (!others.length) return 'Just you';
	if (others.length === 1) return others[0];
	const shown = others.slice(0, 3);
	const more = others.length - shown.length;
	if (more > 0) return `${shown.join(', ')} and ${more} more`;
	return `${shown.slice(0, -1).join(', ')} and ${shown[shown.length - 1]}`;
}

/** What the profile card shows (chat-people.ts): only what /my/team would show this viewer. */
export interface ChatCard {
	tags: string[];
	teams: string[];
	jobs: string[];
	bio: string;
	does: string;
	fact: string;
	email: string;
	phone: string;
	/** Their page in the team directory (directory viewers only, who already see the Roster names there). */
	href: string;
}

// ---------- pictures (step 5) ----------

/** The largest picture one message may carry, after the browser has shrunk it. */
export const MAX_PICTURE_BYTES = 8 * 1024 * 1024;
/** The longest side the browser shrinks a picture to before sending. */
export const PICTURE_EDGE = 2048;
export const PICTURE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type PictureMime = (typeof PICTURE_MIMES)[number];
export const isPictureId = (v: unknown): v is string =>
	typeof v === 'string' && /^p_[a-f0-9]{16}$/.test(v);
export const pictureUrl = (id: string) => `/my/chat/pictures/${id}`;

/** A picture on a message, as a screen gets it. Never a storage key, never who else sees it. */
export interface ChatPicture {
	id: string;
	url: string;
	width: number;
	height: number;
	/** The caption when the writer gave one, else "Picture from <first name>". */
	alt: string;
	/** Leaders only: it was moved to the media library (a draft there). */
	moved?: boolean;
	/** "Tap to show" (build A1): drawn covered until the reader taps it. */
	spoiler?: boolean;
}

/** Alt text for a picture: the writer's words when there are any, else who sent it. */
export function pictureAlt(caption: string, who: string): string {
	return snippetOf(caption, 200) || `Picture from ${who}`;
}

export const PICTURE_WORDS = {
	type: 'Use a JPEG, PNG or WebP picture.',
	big: 'That picture is too big. Keep it under 8 MB.',
	unread: 'That picture could not be read. Try another one.',
	closed: 'Pictures are not open to you here.'
} as const;
export type PictureProblem = keyof typeof PICTURE_WORDS;

// ---------- mentions ----------

/** People one message may mention (more are ignored, so a message cannot ping everyone). */
export const MAX_MENTIONS = 5;
const MENTION_RE = /(^|[^\w@])@([A-Za-z][A-Za-z'-]{0,30})/g;

/** The first names a message mentions with @First, lower case, once each, at most MAX_MENTIONS. */
export function mentionNames(body: string): string[] {
	const out: string[] = [];
	for (const m of body.matchAll(MENTION_RE)) {
		const n = m[2].replace(/['-]+$/, '').toLowerCase();
		if (n && !out.includes(n)) out.push(n);
		if (out.length >= MAX_MENTIONS) break;
	}
	return out;
}

// ---------- reactions and emoji ----------

/** A team emoji's code, without the colons: lower case letters, digits and underscores. */
export const isEmojiCode = (v: unknown): v is string =>
	typeof v === 'string' && /^[a-z0-9_]{2,24}$/.test(v);

const PICTO = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
export const EMOJI_ONLY =
	/^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[‍️⃣#*0-9])+$/u;

/**
 * One to three Unicode emoji and nothing else (spaces between are fine): the message draws them
 * large, as Discord and Slack do. Team emoji and GIFs are never "emoji only".
 */
export function emojiOnly(body: string): boolean {
	const t = body.trim();
	if (!t || t.length > 80) return false;
	const parts = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)]
		.map((x) => x.segment)
		.filter((g) => g.trim());
	return (
		parts.length >= 1 &&
		parts.length <= 3 &&
		parts.every((g) => EMOJI_ONLY.test(g) && PICTO.test(g))
	);
}

/** A reaction is one Unicode emoji (a short sequence) or a team emoji written `:code:`. */
export function isReaction(v: unknown): v is string {
	if (typeof v !== 'string' || !v || v.length > 16) return false;
	const team = /^:([a-z0-9_]{2,24}):$/.exec(v);
	if (team) return true;
	return EMOJI_ONLY.test(v) && PICTO.test(v);
}

/** Different reactions one message may carry, and one person may add to one message. */
export const MAX_REACTIONS = 20;
export const MAX_MY_REACTIONS = 8;
/** The quick row under a message's React button, before the full picker. */
export const QUICK_REACTIONS = ['👍', '❤️', '😂', '🙌', '🙏', '🎉'] as const;
/** Recent emoji kept per person. */
export const MAX_RECENT = 24;

export interface Reaction {
	emoji: string;
	count: number;
	mine: boolean;
	/** First names, for the label on focus and long press. Up to 12. */
	names: string[];
}

/** One "Mentions and replies" row. */
export interface MentionItem {
	/** The person ticked it off on the Mentions page (their own mark; it changes no count). */
	read?: boolean;
	kind: 'mention' | 'reply';
	room: string;
	roomLabel: string;
	who: string;
	body: string;
	at: string;
	id: number;
	/** The root of the thread the message sits in; null when it is in the room itself. */
	root: number | null;
}

// ---------- the team emoji and GIF shelf ----------

/** Largest team emoji file and largest shelf GIF, in bytes. */
export const MAX_EMOJI_BYTES = 256 * 1024;
export const MAX_GIF_BYTES = 4 * 1024 * 1024;
/** Team emoji and shelf GIFs at once (archived ones do not count). */
export const MAX_EMOJI = 60;
export const MAX_GIFS = 120;
/** A shelf GIF plays this many loops, then rests on a still (never past MAX_PLAY_MS). */
export const GIF_LOOPS = 3;
export const MAX_PLAY_MS = 12_000;

export interface TeamEmoji {
	code: string;
	label: string;
	url: string;
}

export interface ShelfGif {
	id: string;
	title: string;
	url: string;
	width: number;
	height: number;
	loopMs: number;
}

/** How long a GIF plays before resting: a few loops, never longer than MAX_PLAY_MS. */
export const playMs = (loopMs: number): number =>
	Math.min(MAX_PLAY_MS, Math.max(1, loopMs || 2000) * GIF_LOOPS);

/** A shelf GIF in a message: the composer writes this token, the reader draws the GIF. */
export const gifToken = (id: string) => `[gif:${id}]`;
export const isFileId = (v: unknown): v is string =>
	typeof v === 'string' && /^[eg]_[a-z0-9]{6,24}$/.test(v);

/** The things a "Talk about this" thread may hang on. More arrive later (faults, posts, guides). */
export const THREAD_KINDS = ['shoot', 'event'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];
export const isThreadKind = (v: unknown): v is ThreadKind =>
	(THREAD_KINDS as readonly unknown[]).includes(v);

/** A thing's id as the pages know it: the shoot and event ids the app makes. */
export const isSubjectId = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);

/** The room id of a thread: fixed by its subject, so the first post makes it and nobody races. */
export const threadRoomId = (kind: ThreadKind, id: string) => `thread:${kind}:${id}`;

// ---------- who may be in a thread ----------

export interface SubjectView {
	/** The thing is gone for good or archived: read only. */
	readOnly: boolean;
}

/** A shoot's thread: whoever may read the shoot board. */
export function mayReadShootThread(roles: readonly AnyRole[]): boolean {
	return can(roles, 'shoots.read');
}

/**
 * An event's thread: a manager of the event's team (any team for coordinators), else a reader of
 * that team's events once it is not a draft. The same rule as the Events page.
 */
export function mayReadEventThread(
	roles: readonly AnyRole[],
	event: { team: TeamId; draft: boolean; roles: readonly { jobKey: string | null }[] },
	youthOn: boolean
): boolean {
	if (mayEditEvent(roles, event.team)) return true;
	return !event.draft && onTeams(event, readableTeams(roles, youthOn));
}

// ---------- what a message says ----------

export type BodyProblem = 'empty' | 'long';

export const BODY_WORDS: Record<BodyProblem, string> = {
	empty: 'Write something first.',
	long: `That is a bit long. Keep it under ${MAX_BODY} characters.`
};

/**
 * Clean what a person typed: plain text only. Line breaks stay (at most one blank line in a
 * row), control characters and zero-width tricks go, edges are trimmed.
 */
export function cleanBody(
	raw: unknown
): { ok: true; body: string } | { ok: false; problem: BodyProblem } {
	const text = (typeof raw === 'string' ? raw : '')
		.replace(/\r\n?/g, '\n')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁠﻿]/g, '')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	if (!text) return { ok: false, problem: 'empty' };
	if ([...text].length > MAX_BODY) return { ok: false, problem: 'long' };
	return { ok: true, body: text };
}

export type Segment = { t: 'text'; v: string } | { t: 'link'; v: string; href: string };

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

/**
 * Cut a body into text and links for drawing as Svelte elements (never `{@html}`). Only
 * `https://` and `http://` addresses become links, and only when `safeHref` agrees; trailing
 * punctuation stays outside the link. Anything else is text, shown as typed.
 */
export function segments(body: string): Token[] {
	const out: Segment[] = [];
	let at = 0;
	for (const m of body.matchAll(URL_RE)) {
		const start = m.index ?? 0;
		let url = m[0];
		const tail = /[.,;:!?)\]]+$/.exec(url);
		if (tail) url = url.slice(0, url.length - tail[0].length);
		if (!url || !safeHref(url)) continue;
		if (start > at) out.push({ t: 'text', v: body.slice(at, start) });
		out.push({ t: 'link', v: url, href: url });
		at = start + url.length;
	}
	if (at < body.length) out.push({ t: 'text', v: body.slice(at) });
	return out.flatMap((s) => (s.t === 'text' ? tokens(s.v) : [s]));
}

/** The words of a message as tokens: text, links, `:code:` team emoji, @mentions and shelf GIFs. */
export type Token =
	| Segment
	| { t: 'emoji'; v: string; code: string }
	| { t: 'mention'; v: string }
	| { t: 'gif'; v: string; id: string }
	| { t: 'giphy'; v: string; ref: string }
	/** A `[room:team:av]` link the composer wrote for a picked `#room`: drawn as a pill that opens it. */
	| { t: 'room'; v: string; id: string };

const TOKEN_RE =
	/\[gif:(g_[a-z0-9]{6,24})\]|:([a-z0-9_]{2,24}):|(^|[^\w@])(@[A-Za-z][A-Za-z'-]{0,30})|\[giphy:([m0-4]\/[A-Za-z0-9._=~/-]{3,300}@\d{1,4}x\d{1,4})\]|\[room:([a-z0-9:_-]{2,60})\]/g;

/**
 * Cut plain text into tokens. Each token keeps the exact characters typed in `v`, so a reader
 * that does not know a team emoji or a GIF simply shows the words. Used inside `segments`.
 */
function tokens(text: string): Token[] {
	const out: Token[] = [];
	let at = 0;
	const push = (t: Token) => {
		const last = out.at(-1);
		if (t.t === 'text' && last?.t === 'text') last.v += t.v;
		else if (t.v) out.push(t);
	};
	for (const m of text.matchAll(TOKEN_RE)) {
		let start = m.index ?? 0;
		if (m[4]) start += m[3].length;
		if (start > at) push({ t: 'text', v: text.slice(at, start) });
		if (m[6]) push({ t: 'room', v: m[0], id: m[6] });
		else if (m[5]) push({ t: 'giphy', v: m[0], ref: m[5] });
		else if (m[1]) push({ t: 'gif', v: m[0], id: m[1] });
		else if (m[2]) push({ t: 'emoji', v: m[0], code: m[2] });
		else push({ t: 'mention', v: m[4] });
		at = start + (m[1] || m[2] || m[5] || m[6] ? m[0].length : m[4].length);
	}
	if (at < text.length) push({ t: 'text', v: text.slice(at) });
	return out;
}

/** Tokens of a whole body: what the room and thread screens draw. */
export const tokensOf = (body: string): Token[] => segments(body) as Token[];

// ---------- what a reader is shown ----------

/** The first name of a rota name; a person with no name reads as "Someone". */
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] || 'Someone';

export type MessageState = 'shown' | 'down' | 'hidden';

export interface MessageRow {
	id: number;
	author: string;
	body: string;
	at: string;
	taken_down_at: string | null;
	hidden_at: string | null;
	reply_to?: number | null;
	pinned_at?: string | null;
	/** An inline reply (build A1): the room message this answers. */
	ref_id?: number | null;
	/** Build C: when the writer last edited it (the words before stay for chat.oversee). */
	edited_at?: string | null;
	/** A forward's snapshot (who wrote it, where, when): JSON, written only by the forward door. */
	fwd?: string | null;
}

/** What a forwarded message says about where it came from: a snapshot, never a live link. */
export interface ForwardedFrom {
	who: string;
	room: string;
	at: string;
	/** What the forwarder said above it (plain words; never mentions anyone). */
	note?: string;
}

/** Read a stored forward snapshot; anything malformed is no label at all. */
export function parseForwarded(raw: string | null | undefined): ForwardedFrom | null {
	if (!raw) return null;
	try {
		const v = JSON.parse(raw) as Partial<ForwardedFrom>;
		return typeof v.who === 'string' && typeof v.room === 'string' && typeof v.at === 'string'
			? {
					who: v.who.slice(0, 40),
					room: v.room.slice(0, 60),
					at: v.at,
					...(typeof v.note === 'string' && v.note ? { note: v.note.slice(0, 300) } : {})
				}
			: null;
	} catch {
		return null;
	}
}

/**
 * The quick reactions for one person: their own most used first (unicode or team emoji), then the
 * fixed ones to fill `n` places. Pure: the layout passes the D1 list.
 */
export function quickReactions(frequent: readonly string[] | undefined, n: number): string[] {
	const out: string[] = [];
	for (const e of [...(frequent ?? []), ...QUICK_REACTIONS]) {
		if (e && !out.includes(e)) out.push(e);
		if (out.length >= n) break;
	}
	return out;
}

/** Does this message mention the reader: by first name, @room, or @leaders when they lead. */
export function mentionsPerson(body: string, me: string, leader = false): boolean {
	if (!body.includes('@')) return false;
	const names = mentionNames(body);
	const first = me.trim().split(/\s+/)[0]?.toLowerCase();
	return (
		(!!first && names.includes(first)) ||
		names.includes('room') ||
		(leader && names.includes('leaders'))
	);
}

/** One message as a screen gets it. First names only; the author key never leaves the server. */
export interface ChatMessage {
	id: number;
	who: string;
	mine: boolean;
	at: string;
	state: MessageState;
	/** Empty for a team reader when the message is taken down or hidden. */
	body: string;
	/** Leaders only: the words of a taken-down or hidden message, marked, never shown to the team. */
	record: boolean;
	/** Rooms only (steps 2+): the thread root this replies to, replies under it, reactions, pin. */
	root?: number | null;
	replies?: number;
	lastReplyAt?: string | null;
	/** Up to three recent repliers' faces for the parent's footer: first name and opaque id. */
	repliers?: { name: string; pid?: string }[];
	/** The viewer follows this thread (they started it or replied, or chose to), unless they left it. */
	following?: boolean;
	reactions?: Reaction[];
	pinned?: boolean;
	/** Step 5: one picture, or none. A taken-down or hidden message shows the team none. */
	picture?: ChatPicture | null;
	/** The writer's opaque person id (`personKeyOf`), for their card and presence; never the name. */
	pid?: string;
	/** A chip beside the name: "Leader" or the writer's first team. Never Youth. */
	chip?: string;
	/** An inline reply (build A1): who and what it answers, first name and first words only. */
	ref?: RefView;
	/** Build A2: up to ten files (pictures draw as a mosaic), in their order. Same rule as pictures. */
	files?: ChatFileView[];
	/** Build A2: the card for the first link, from the hub's stored copy (never fetched on a read). */
	preview?: PreviewView;
	/** Build A2: a poll; the words are its question. */
	poll?: PollView;
	/** Build A2: an event or shoot card with Yes, Maybe and No. */
	card?: CardView;
	/** Build C: a line the hub wrote (author `hub`), drawn as a calm row, with a hub path to open. */
	bot?: { href: string; kind: string };
	/** Build C: the writer edited it (an "edited" mark). */
	edited?: boolean;
	/** When it was last edited (the mark's hover words). */
	editedAt?: string;
	/** A forwarded snapshot: where it came from. An edit of the original never changes this copy. */
	fwd?: ForwardedFrom;
	/** Build C, help-desk: the question's tag and whether it is answered. */
	forum?: { tag: string; answered: boolean; mayMark: boolean };
}

export function messageState(m: Pick<MessageRow, 'taken_down_at' | 'hidden_at'>): MessageState {
	if (m.hidden_at) return 'hidden';
	if (m.taken_down_at) return 'down';
	return 'shown';
}

/**
 * What one person sees of one message. The team sees a taken-down or hidden message as a quiet
 * line with no words; leaders (`chat.oversee`) keep the words, marked as the record.
 */
export function viewMessage(
	m: MessageRow,
	viewer: { key: string; oversee: boolean },
	nameOf: (author: string) => string = firstNameOf
): ChatMessage {
	const state = messageState(m);
	const keep = state === 'shown' || viewer.oversee;
	return {
		id: m.id,
		who: nameOf(m.author),
		mine: m.author === viewer.key,
		at: m.at,
		state,
		body: keep ? m.body : '',
		record: state !== 'shown' && viewer.oversee,
		root: m.reply_to ?? null,
		pinned: !!m.pinned_at && state === 'shown',
		...(m.author === HUB_AUTHOR ? { who: HUB_NAME, bot: { href: '', kind: '' } } : {}),
		...(m.edited_at && keep ? { edited: true, editedAt: m.edited_at } : {}),
		...(keep && parseForwarded(m.fwd) ? { fwd: parseForwarded(m.fwd)! } : {})
	};
}

export const STATE_WORDS: Record<Exclude<MessageState, 'shown'>, string> = {
	down: 'Taken down by the writer',
	hidden: 'Hidden by a leader'
};

/** The line every thread shows at the top: safeguarding in plain words, never church policy. */
export const LEADERS_READ_WORDS = 'Leaders can read this conversation.';

/** The words a refused post or action may show. Reasons a person should not learn stay vague. */
export const POST_WORDS = {
	rate: 'You are going quickly. Give it a minute and try again.',
	closed: 'This conversation is closed.',
	gone: 'That is not available now.'
} as const;

// ---------- how a thread is laid out ----------

const CHURCH_TZ = 'America/New_York';
/** Messages by the same person this close together read as one run (no repeated name). */
export const RUN_MS = 5 * 60_000;

/** The church-time calendar day of a moment, as YYYY-MM-DD. */
export const dayKey = (iso: string): string =>
	new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date(iso));

/** "Today", "Yesterday" or "Mon, Dec 8" for the line between days. */
export function dayWords(iso: string, nowIso: string): string {
	const d = dayKey(iso);
	const now = dayKey(nowIso);
	if (d === now) return 'Today';
	const yesterday = dayKey(new Date(new Date(nowIso).getTime() - 86_400_000).toISOString());
	if (d === yesterday) return 'Yesterday';
	return new Date(iso).toLocaleDateString('en-US', {
		timeZone: CHURCH_TZ,
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});
}

/** What sits before each message: a day line, the "New" line, and whether it starts a run. */
export interface Placed {
	m: ChatMessage;
	day: string | null;
	isNew: boolean;
	startsRun: boolean;
	endsRun: boolean;
}

export function place(
	messages: readonly ChatMessage[],
	readUpTo: number,
	nowIso: string
): Placed[] {
	let newShown = false;
	const out: Placed[] = messages.map((m, i) => {
		const prev = messages[i - 1];
		const newDay = !prev || dayKey(prev.at) !== dayKey(m.at);
		const isNew = !newShown && !m.mine && m.id > readUpTo && m.state === 'shown';
		if (isNew) newShown = true;
		const startsRun =
			newDay ||
			isNew ||
			!prev ||
			prev.who !== m.who ||
			prev.mine !== m.mine ||
			new Date(m.at).getTime() - new Date(prev.at).getTime() > RUN_MS ||
			prev.state !== 'shown' ||
			m.state !== 'shown';
		return { m, day: newDay ? dayWords(m.at, nowIso) : null, isNew, startsRun, endsRun: false };
	});
	for (let i = 0; i < out.length; i++) out[i].endsRun = !out[i + 1] || out[i + 1].startsRun;
	return out;
}
