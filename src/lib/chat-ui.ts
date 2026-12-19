// Small pure helpers for the chat screens (components under src/lib/components/chat): church-time
// words, the room groups of the rail and the quick switcher, and the shapes the layout hands over.
// Nothing here talks to the server. First names only, as the server gives them.
import { serviceName } from '#lib/catalog.js';
import { ROOM_TEAMS, dayWords, leadersRoomTeam, type ShelfGif, type TeamEmoji } from '#lib/chat.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { HUB_CATEGORIES, hubDef } from '#lib/chat-hub.js';

/** A room as the Chat layout lists it. */
/** One direct message in the rail (from the layout: opaque ids and first names only). */
export interface DmItem {
	id: string;
	label: string;
	group: boolean;
	unread: number;
	lastAt?: string | null;
	/** "You: ..." or "Pat: ..." for the newest message; empty before the first. */
	preview?: string;
	people: { pid: string; name: string; first: string; status?: string }[];
	/** This person pinned it to the top of their own list. */
	pinned?: boolean;
	/** This person hid it and nobody has written in it since. */
	hidden?: boolean;
	/** The person's own mute: an ISO time or 'forever' (sent only while it holds). */
	muteUntil?: string;
	/** Unsent words are saved for it (the person's own draft). */
	draft?: boolean;
}

/** One round tile in the phone's places strip (`PlacesStrip`). */
export interface PlaceTile {
	key: string;
	label: string;
	sem: string;
	href: string;
	unread: number;
}

export interface RoomItem {
	id: string;
	kind:
		'team' | 'leaders' | 'custom' | 'sunday' | 'thread' | 'ask' | 'dm' | 'hub' | 'job' | 'first';
	team: TeamId | null;
	label: string;
	/** Build C: the rail category of a room that makes itself (`HUB_CATEGORIES`, or 'sunday'). */
	category?: string;
	unread: number;
	lastAt: string | null;
	overseen: boolean;
	/** A Sunday crew room (step 3): service, date, start time and phase. No names. */
	sunday?: {
		service: string;
		date: string;
		time: string | null;
		phase: 'early' | 'open' | 'over' | 'archived';
	};
	/** "Ask the leaders" (step 5): the viewer's own thread, or for leaders one person's ask. */
	ask?: { mine: boolean; waiting: boolean; who: string };
	/** This person pinned it: it leads their rail in a "Pinned" group. */
	pinned?: boolean;
	/** Unread messages that name this person: a part of `unread`. */
	mentions?: number;
	/** The person's own mute: an ISO time or 'forever' (sent only while it holds). */
	muteUntil?: string;
	/** Unsent words are saved for it (the person's own draft). */
	draft?: boolean;
}

/** One picture in the viewer (step 5): the room's pictures in order, first names only. */
export interface ViewerPic {
	id: string;
	url: string;
	alt: string;
	who: string;
	at: string;
	width: number;
	height: number;
	moved?: boolean;
	/** A picture among a message's files (build A2): no "Move to the media library". */
	file?: boolean;
}

/** The pictures in a list of messages, oldest first, for the viewer's Previous and Next. */
export function viewerPics(
	messages: readonly {
		who: string;
		at: string;
		picture?: {
			id: string;
			url: string;
			alt: string;
			width: number;
			height: number;
			moved?: boolean;
		} | null;
		files?: {
			id: string;
			kind: string;
			url: string;
			width: number | null;
			height: number | null;
		}[];
	}[]
): ViewerPic[] {
	return messages.flatMap((m) => [
		...(m.picture ? [{ ...m.picture, who: m.who, at: m.at }] : []),
		// Build A2: pictures among a message's files, in their order (never moved to the library).
		...(m.files ?? [])
			.filter((f) => f.kind === 'picture')
			.map((f) => ({
				id: f.id,
				url: f.url,
				alt: `Picture from ${m.who}`,
				who: m.who,
				at: m.at,
				width: f.width ?? 0,
				height: f.height ?? 0,
				file: true
			}))
	]);
}

/** Where "Ask the leaders" starts (it sends someone with a thread already straight to it). */
export const ASK_HREF = '/my/chat/ask';

export interface Shelf {
	emoji: TeamEmoji[];
	gifs: ShelfGif[];
}

export const roomHref = (id: string) => `/my/chat/r/${encodeURIComponent(id)}`;
export const MENTIONS_HREF = '/my/chat/mentions';
export const SAVED_HREF = '/my/chat/saved';
export const THREADS_HREF = '/my/chat/threads';

export interface RoomGroup {
	key: string;
	label: string;
	rooms: RoomItem[];
}

/**
 * The rail's groups: the Sunday crew rooms first ("This Sunday", or "Last Sunday" once they are
 * all read only), Everyone, then one per team (its room first, its custom rooms, then its locked
 * Leaders room), and `other` for rooms a leader reads only by oversight, not as a member or lead.
 */
export function groupRooms(rooms: readonly RoomItem[]): {
	groups: RoomGroup[];
	other: RoomItem[];
	/** The viewer's own "Ask the leaders" thread (the rail draws it as its own row). */
	ask: RoomItem | null;
} {
	const ask = rooms.find((r) => r.kind === 'ask' && r.ask?.mine) ?? null;
	// A room the person pinned leads the rail in its own group and leaves its usual one.
	const pins = rooms.filter((r) => r.pinned && r.kind !== 'ask');
	const mine = rooms.filter((r) => !r.overseen && r.kind !== 'ask' && !r.pinned);
	const groups: RoomGroup[] = [];
	if (pins.length) groups.push({ key: 'pinned', label: 'Pinned', rooms: pins });
	const crews = mine.filter((r) => r.kind === 'sunday' || r.category === 'sunday');
	if (crews.length) {
		const past =
			crews.every((r) => r.kind !== 'sunday' || r.sunday?.phase === 'over') &&
			crews.some((r) => r.kind === 'sunday');
		groups.push({ key: 'sunday', label: past ? 'Last Sunday' : 'This Sunday', rooms: crews });
	}
	// Everyone leads, then each team: its channel, its custom rooms, its locked Leaders room last.
	const everyone = mine.filter((r) => r.kind === 'custom' && r.team === null);
	if (everyone.length) groups.push({ key: 'everyone', label: 'Everyone', rooms: everyone });
	for (const t of ROOM_TEAMS) {
		const rank = (r: RoomItem) => (r.kind === 'team' ? 0 : r.kind === 'leaders' ? 2 : 1);
		const inTeam = mine.filter(
			(r) =>
				(r.team === t && (r.kind === 'team' || r.kind === 'custom')) ||
				(r.kind === 'leaders' && leadersRoomTeam(r.id) === t)
		);
		inTeam.sort((a, b) => rank(a) - rank(b));
		if (inTeam.length) groups.push({ key: t, label: TEAM_LABELS[t], rooms: inTeam });
	}
	// Build C: rooms that make themselves, one group per category, in `HUB_CATEGORIES` order.
	for (const c of HUB_CATEGORIES) {
		const inCat = mine.filter((r) => r.category === c.key);
		if (inCat.length) groups.push({ key: `made-${c.key}`, label: c.label, rooms: inCat });
	}
	// Leaders: every ask, waiting ones first (the server already sorts them that way).
	const asks = rooms.filter((r) => r.kind === 'ask' && !r.ask?.mine);
	if (asks.length) groups.push({ key: 'asks', label: 'Asks to the leaders', rooms: asks });
	return { groups, other: rooms.filter((r) => r.overseen && !r.pinned), ask };
}

/** "2:14pm", church time. */
export const clock = (iso: string, h24 = clockStyle.h24) =>
	new Date(iso)
		.toLocaleTimeString(h24 ? 'en-GB' : 'en-US', {
			timeZone: 'America/New_York',
			hour: h24 ? '2-digit' : 'numeric',
			minute: '2-digit',
			hour12: !h24
		})
		.toLowerCase()
		.replace(/\s/g, '');

/**
 * The person's 12 or 24 hour choice (Settings, Appearance; D1 chat_prefs). Set from the chat frame
 * in the browser only (an effect), so the server always draws the 12 hour default.
 */
export const clockStyle = { h24: false };

/** "Monday, December 8, 2:14 PM", church time, for a hover title. */
export const fullTime = (iso: string) =>
	new Date(iso).toLocaleString('en-US', {
		timeZone: 'America/New_York',
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		hour: 'numeric',
		minute: '2-digit'
	});

/**
 * A message head's time: "Today at 10:14", "Yesterday at 6:02pm", then the date ("Dec 8", with the
 * year once it is not this one). The full day and time stay in the hover title (`fullTime`).
 */
export function headStamp(iso: string, nowIso: string): string {
	const day = dayWords(iso, nowIso);
	if (day === 'Today' || day === 'Yesterday') return `${day} at ${clock(iso)}`;
	const d = new Date(iso);
	const sameYear =
		d.toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric' }) ===
		new Date(nowIso).toLocaleDateString('en-US', { timeZone: 'America/New_York', year: 'numeric' });
	return d.toLocaleDateString('en-US', {
		timeZone: 'America/New_York',
		month: 'short',
		day: 'numeric',
		...(sameYear ? {} : { year: 'numeric' })
	});
}

/** Short "Dec 8" for a mention row older than today, else the clock. */
export function shortWhen(iso: string, nowIso: string): string {
	const day = (s: string) =>
		new Date(s).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
	if (day(iso) === day(nowIso)) return clock(iso);
	return new Date(iso).toLocaleDateString('en-US', {
		timeZone: 'America/New_York',
		month: 'short',
		day: 'numeric'
	});
}

/** A conversation's age, short: "now", "5m", "3h", "11d", "3mo", "2y" (with the words for readers). */
export function agoShort(iso: string, nowIso: string): { short: string; words: string } {
	const mins = Math.max(0, (Date.parse(nowIso) - Date.parse(iso)) / 60_000);
	const say = (n: number, s: string, w: string) => ({
		short: `${n}${s}`,
		words: `${n} ${w}${n === 1 ? '' : 's'} ago`
	});
	if (!Number.isFinite(mins) || mins < 1) return { short: 'now', words: 'just now' };
	if (mins < 60) return say(Math.floor(mins), 'm', 'minute');
	if (mins < 1440) return say(Math.floor(mins / 60), 'h', 'hour');
	if (mins < 1440 * 30) return say(Math.floor(mins / 1440), 'd', 'day');
	if (mins < 1440 * 365) return say(Math.floor(mins / (1440 * 30)), 'mo', 'month');
	return say(Math.floor(mins / (1440 * 365)), 'y', 'year');
}

/** First names for a reaction label: "Sam, Pat and Jordan" (more than six: "Sam, Pat and 4 more"). */
export function namesWords(names: readonly string[], count: number): string {
	const shown = names.slice(0, 6);
	const more = count - shown.length;
	if (!shown.length) return `${count} ${count === 1 ? 'person' : 'people'}`;
	if (more > 0) return `${shown.join(', ')} and ${more} more`;
	if (shown.length === 1) return shown[0];
	return `${shown.slice(0, -1).join(', ')} and ${shown.at(-1)}`;
}

/**
 * The semantics key of a room's tile (DESIGN.md "Chat", the rail): a team room or a custom room
 * takes its team's tile, Leaders, Everyone, a Sunday crew and an ask their own.
 */
export function roomSem(r: Pick<RoomItem, 'kind' | 'team'> & { id?: string }): string {
	if (r.kind === 'hub' && r.id) return hubDef(r.id)?.sem ?? 'chat-room-info';
	if (r.kind === 'job') return 'chat-room-job';
	if (r.kind === 'first') return 'chat-room-first';
	if (r.kind === 'thread') return 'chat-room-event';
	if (r.kind === 'sunday') return 'chat-room-crew';
	if (r.kind === 'ask') return 'chat-room-ask';
	if (r.kind === 'dm') return 'chat-room-dm';
	if (r.kind === 'leaders') return 'chat-room-leaders';
	if (r.team) return `chat-room-${r.team}`;
	return 'chat-room-everyone';
}

/** The tints a writer's initial may wear: decorative, always beside the first name. */
const TONES = ['blue', 'indigo', 'purple', 'pink', 'orange', 'cyan', 'slate'] as const;

/** The same first name always gets the same tint (a small string hash; nothing is stored). */
export function toneOf(name: string): (typeof TONES)[number] {
	let h = 0;
	for (const ch of name.toLowerCase()) h = (h * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
	return TONES[h % TONES.length];
}

/** Is this a pointer that taps (a phone or tablet)? Read when needed, never cached. */
export const coarsePointer = () =>
	typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/** One conversation in the frame's Chat side panel. */
export interface PanelRoom {
	id: string;
	label: string;
	dm: boolean;
	unread: number;
}

type PanelSource = Pick<RoomItem, 'id' | 'label' | 'unread'> & {
	kind?: RoomItem['kind'];
	overseen?: boolean;
	hidden?: boolean;
	lastAt?: string | null;
	sunday?: RoomItem['sunday'];
	ask?: RoomItem['ask'];
};

/**
 * The side panel's list: conversations with something unread first, then the newest, rooms and
 * direct messages together. Hidden direct messages and rooms read only by oversight stay on the
 * Chat page.
 */
export function panelRooms(
	rooms: readonly PanelSource[],
	dms: readonly PanelSource[]
): PanelRoom[] {
	return [...rooms.map((r) => ({ r, dm: false })), ...dms.map((r) => ({ r, dm: true }))]
		.filter(({ r }) => !r.hidden && !r.overseen)
		.sort(
			(a, b) =>
				Number(b.r.unread > 0) - Number(a.r.unread > 0) ||
				(b.r.lastAt ?? '').localeCompare(a.r.lastAt ?? '')
		)
		.map(({ r, dm }) => ({
			id: r.id,
			label: r.sunday ? `${serviceName(r.sunday.service)} crew` : (r.ask?.who ?? r.label),
			dm,
			unread: r.unread
		}));
}
