// The message bar's one suggestion list (docs/REFERENCE.md "Team chat", "Suggestions"): four
// triggers, `@` people, `#` rooms, `:` emoji and `/` commands, all answered by the same pure
// functions so the list, its order and its keys are the same everywhere. Also the emoticons that
// turn into emoji (`:)` and friends). No D1, no DOM: Composer.svelte only draws the answers.
import { COMMANDS } from './chat-hub.js';
import { EMOJI_GROUPS } from './chat-emoji-data.js';
import type { RoomItem } from './chat-ui.js';

export type TriggerKind = '@' | '#' | ':' | '/';

export interface Trigger {
	kind: TriggerKind;
	/** What has been typed after the trigger character. */
	query: string;
	/** Index of the trigger character in the text. */
	start: number;
}

/** Most rows a list shows. */
export const MAX_ROWS = 8;

/**
 * The trigger the caret is inside, or null. `@`, `#` and `:` open mid-sentence after a space or a
 * bracket, or at the start; `:` waits for two letters (so "10:30" and "http:" never open it); `/`
 * only at the very start of the message, while the command name is being typed.
 */
export function triggerAt(text: string, caret: number): Trigger | null {
	const before = text.slice(0, caret);
	let m = /(^|[\s(])@([A-Za-z'-]{0,30})$/.exec(before);
	if (m) return { kind: '@', query: m[2], start: before.length - m[2].length - 1 };
	m = /(^|[\s(])#([A-Za-z0-9-]{0,30})$/.exec(before);
	if (m) return { kind: '#', query: m[2], start: before.length - m[2].length - 1 };
	m = /(^|[\s(]):([A-Za-z][A-Za-z0-9_]+)$/.exec(before);
	if (m) return { kind: ':', query: m[2], start: before.length - m[2].length - 1 };
	m = /^\/([a-z-]{0,12})$/i.exec(before);
	if (m) return { kind: '/', query: m[1], start: 0 };
	return null;
}

/** 0 when the name starts with the query, 1 when it holds it anywhere, null for no match. */
export function matchRank(name: string, query: string): 0 | 1 | null {
	const n = name.toLowerCase();
	const q = query.toLowerCase();
	if (!q) return 0;
	if (n.startsWith(q)) return 0;
	// A later word of a name ("Pat Smith" for "sm") counts as the start of that word, not a middle hit.
	if (n.split(/[\s-]+/).some((w) => w.startsWith(q))) return 0;
	return n.includes(q) ? 1 : null;
}

// ---------- @ people and groups ----------

export interface SuggestPerson {
	/** First name or "First L.": what is shown. */
	name: string;
	pid?: string;
	chip?: string;
	presence?: string | null;
}

export interface PersonRow {
	kind: 'person';
	key: string;
	/** What goes after the @ when accepted: the first name. */
	insert: string;
	person: SuggestPerson;
}
export interface GroupRow {
	kind: 'group';
	key: string;
	insert: string;
	label: string;
	help: string;
}

export const firstOf = (name: string): string => name.trim().split(/\s+/)[0] ?? '';

/**
 * People for `@`: a match on the start of a name before a match anywhere; among equals, people who
 * wrote in this room lately first (most recent first, `recent` is first names newest first), then
 * A to Z. At most MAX_ROWS people; then `@room` (leaders only, `mayRoom`) and `@leaders` when the
 * query fits them. The writer is never offered.
 */
export function suggestPeople(
	people: readonly SuggestPerson[],
	query: string,
	opts: { recent?: readonly string[]; me?: string; mayRoom?: boolean } = {}
): (PersonRow | GroupRow)[] {
	const recent = (opts.recent ?? []).map((r) => firstOf(r).toLowerCase());
	const me = (opts.me ?? '').toLowerCase();
	const seen = new Set<string>();
	const ranked: { p: SuggestPerson; rank: number; at: number }[] = [];
	for (const p of people) {
		const first = firstOf(p.name).toLowerCase();
		if (!first || first === me || seen.has(p.pid ?? p.name.toLowerCase())) continue;
		const rank = matchRank(p.name, query);
		if (rank === null) continue;
		seen.add(p.pid ?? p.name.toLowerCase());
		const at = recent.indexOf(first);
		ranked.push({ p, rank, at: at === -1 ? Number.MAX_SAFE_INTEGER : at });
	}
	ranked.sort((a, b) => a.rank - b.rank || a.at - b.at || a.p.name.localeCompare(b.p.name));
	const rows: (PersonRow | GroupRow)[] = ranked.slice(0, MAX_ROWS).map(({ p }) => ({
		kind: 'person',
		key: `p:${p.pid ?? p.name}`,
		insert: firstOf(p.name),
		person: p
	}));
	const q = query.toLowerCase();
	if (opts.mayRoom && 'room'.startsWith(q))
		rows.push({
			kind: 'group',
			key: 'g:room',
			insert: 'room',
			label: 'room',
			help: 'Everyone who can read this room'
		});
	if ('leaders'.startsWith(q))
		rows.push({
			kind: 'group',
			key: 'g:leaders',
			insert: 'leaders',
			label: 'leaders',
			help: 'The leaders of the team'
		});
	return rows;
}

// ---------- # rooms ----------

export interface RoomRow {
	kind: 'room';
	key: string;
	room: RoomItem;
}

/** Rooms a person may link: only from their own list, never a DM, an ask or a thread. */
export const linkableRoom = (r: RoomItem): boolean =>
	!['dm', 'ask', 'thread'].includes(r.kind) && !!r.label;

export function suggestRooms(rooms: readonly RoomItem[], query: string): RoomRow[] {
	return rooms
		.filter(linkableRoom)
		.map((r) => ({ r, rank: matchRank(r.label, query) }))
		.filter((x): x is { r: RoomItem; rank: 0 | 1 } => x.rank !== null)
		.sort((a, b) => a.rank - b.rank || a.r.label.localeCompare(b.r.label))
		.slice(0, MAX_ROWS)
		.map(({ r }) => ({ kind: 'room', key: `r:${r.id}`, room: r }));
}

/** The words in a room link token: `[room:team:av]`. */
export const ROOM_TOKEN_RE = /\[room:([a-z0-9:_-]{2,60})\]/g;

/**
 * Turn the `#Label` the person picked into the room token that is stored. Only labels they
 * actually picked (`picked`, label to id) are turned, longest label first, whole words only.
 */
export function roomTokens(text: string, picked: ReadonlyMap<string, string>): string {
	let out = text;
	for (const [label, id] of [...picked].sort((a, b) => b[0].length - a[0].length)) {
		const esc = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		out = out.replace(new RegExp(`(^|[\\s(])#${esc}(?![\\w-])`, 'g'), `$1[room:${id}]`);
	}
	return out;
}

// ---------- : emoji ----------

export interface EmojiRow {
	kind: 'emoji';
	key: string;
	/** What is inserted: the character, or `:code:` for a team emoji. */
	value: string;
	label: string;
	/** `:name:` shown beside it. */
	code: string;
	/** A team emoji's picture, when the page has it. */
	url?: string;
}

export interface TeamEmoji {
	code: string;
	label: string;
	url?: string;
}

const slug = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.replace(/^_|_$/g, '');

let flat: { ch: string; name: string; words: string }[] | null = null;
function allEmoji() {
	return (flat ??= EMOJI_GROUPS.flatMap((g) =>
		g.items.map(([ch, name, words]) => ({ ch, name, words }))
	));
}

/**
 * Emoji for `:query` (two letters or more): the name starting with the query first, then anywhere
 * in the name, then in its search words; the person's frequent ones, then team emoji, ahead of the
 * rest at the same rank.
 */
export function suggestEmoji(
	query: string,
	opts: { team?: readonly TeamEmoji[]; frequent?: readonly string[] } = {}
): EmojiRow[] {
	const q = query.toLowerCase().replace(/^:|:$/g, '');
	if (q.length < 2) return [];
	const freq = opts.frequent ?? [];
	type Cand = EmojiRow & { rank: number; f: number };
	const out: Cand[] = [];
	const rankOf = (code: string, words = ''): number | null => {
		if (code.startsWith(q)) return 0;
		if (code.split('_').some((w) => w.startsWith(q))) return 1;
		if (code.includes(q)) return 2;
		if (
			words &&
			words
				.toLowerCase()
				.split(/\s+/)
				.some((w) => w.startsWith(q))
		)
			return 3;
		return null;
	};
	for (const t of opts.team ?? []) {
		const rank = rankOf(t.code.toLowerCase(), t.label);
		if (rank === null) continue;
		const value = `:${t.code}:`;
		const f = freq.indexOf(value);
		out.push({
			kind: 'emoji',
			key: `e:${value}`,
			value,
			label: t.label || t.code,
			code: t.code,
			url: t.url,
			rank,
			f: f === -1 ? 999 : f
		});
	}
	for (const e of allEmoji()) {
		const code = slug(e.name);
		const rank = rankOf(code, e.words);
		if (rank === null) continue;
		const f = freq.indexOf(e.ch);
		out.push({
			kind: 'emoji',
			key: `e:${e.ch}`,
			value: e.ch,
			label: e.name,
			code,
			rank,
			f: f === -1 ? 999 : f
		});
	}
	out.sort(
		(a, b) =>
			a.rank - b.rank ||
			a.f - b.f ||
			Number(!!b.url) - Number(!!a.url) ||
			a.code.length - b.code.length ||
			a.code.localeCompare(b.code)
	);
	return out.slice(0, MAX_ROWS).map(({ rank: _r, f: _f, ...row }) => row);
}

// ---------- emoticons ----------

export const EMOTICONS: Readonly<Record<string, string>> = {
	':)': '🙂',
	':-)': '🙂',
	':(': '🙁',
	':-(': '🙁',
	':D': '😀',
	':-D': '😀',
	';)': '😉',
	';-)': '😉',
	':P': '😛',
	':p': '😛',
	':O': '😮',
	":'(": '😢',
	'<3': '❤️'
};

export interface Turned {
	text: string;
	caret: number;
	/** The text and caret before the turn, so Ctrl+Z or Backspace right after can put them back. */
	undo: { text: string; caret: number };
}

/**
 * The person just typed a space: when the word before it is an emoticon (and stands alone), turn
 * it into its emoji. Returns null when nothing turns. `caret` is just after the space.
 */
export function turnEmoticon(text: string, caret: number): Turned | null {
	if (caret < 3 || text[caret - 1] !== ' ') return null;
	const before = text.slice(0, caret - 1);
	const m = /(^|\s)(\S{2,3})$/.exec(before);
	if (!m) return null;
	const emoji = EMOTICONS[m[2]];
	if (!emoji) return null;
	const at = before.length - m[2].length;
	const next = `${text.slice(0, at)}${emoji} ${text.slice(caret)}`;
	return {
		text: next,
		caret: at + emoji.length + 1,
		undo: { text, caret }
	};
}

// ---------- / commands ----------

export interface CommandRow {
	kind: 'command';
	key: string;
	name: string;
	/** The usage with the name cut off: "<words>", "me <when> <words>". */
	hint: string;
	help: string;
}

/** Commands for `/query`: name starting with it first, then anywhere; the one list in chat-hub.ts. */
export function suggestCommands(query: string): CommandRow[] {
	return COMMANDS.map((c) => ({ c, rank: matchRank(c.name, query) }))
		.filter((x): x is { c: (typeof COMMANDS)[number]; rank: 0 | 1 } => x.rank !== null)
		.sort((a, b) => a.rank - b.rank)
		.slice(0, MAX_ROWS)
		.map(({ c }) => ({
			kind: 'command',
			key: `c:${c.name}`,
			name: c.name,
			hint: c.usage.replace(/^\/[a-z-]+\s*/, ''),
			help: c.help
		}));
}

export type Row = PersonRow | GroupRow | RoomRow | EmojiRow | CommandRow;
