// Team chat, build A1 (docs/CHAT-NEXT-PLAN.md section 1, docs/REFERENCE.md "Team chat"): the person's own chat
// choices, the settings menu's sections, formatting inside a message, and the picker's GIF words.
// Pure (no D1): the server (chat.ts) cleans with these, the screens read the same shapes.
import { giphyPicture, GIPHY_REF_RE } from './giphy.js';

// ---------- the person's own choices (chat_prefs) ----------

export type Density = 'cozy' | 'compact';
export type Spacing = 'standard' | 'roomy';
export type DmFrom = 'team' | 'leaders';
export type Level = 'all' | 'highlights' | 'mentions' | 'nothing';

export interface ChatPrefs {
	density: Density;
	avatars: boolean;
	clock24: boolean;
	gifAutoplay: boolean;
	spacing: Spacing;
	dmFrom: DmFrom;
	roomLevel: Level;
	dmLevel: Level;
	/** A short chime when a message lands while the hub is open. Off by default. */
	sounds: boolean;
}

export const DEFAULT_PREFS: ChatPrefs = {
	density: 'cozy',
	avatars: true,
	clock24: false,
	gifAutoplay: true,
	spacing: 'standard',
	dmFrom: 'team',
	roomLevel: 'mentions',
	dmLevel: 'all',
	sounds: false
};

const DENSITIES: readonly Density[] = ['cozy', 'compact'];
const SPACINGS: readonly Spacing[] = ['standard', 'roomy'];
const DM_FROM: readonly DmFrom[] = ['team', 'leaders'];
export const LEVELS: readonly Level[] = ['all', 'highlights', 'mentions', 'nothing'];

export const isLevel = (v: unknown): v is Level => LEVELS.includes(v as Level);

const onOff = (v: unknown, fallback: boolean): boolean =>
	v === true || v === 'on' || v === '1' || v === 1
		? true
		: v === false || v === 'off' || v === '0' || v === 0
			? false
			: fallback;

/**
 * Merge a change into the person's choices: only known keys with allowed values are taken, the
 * rest stay as they were. Never throws; an unknown value is simply ignored.
 */
export function cleanPrefs(
	raw: Record<string, unknown>,
	base: ChatPrefs = DEFAULT_PREFS
): ChatPrefs {
	const out = { ...base };
	if (DENSITIES.includes(raw.density as Density)) out.density = raw.density as Density;
	if (SPACINGS.includes(raw.spacing as Spacing)) out.spacing = raw.spacing as Spacing;
	if (DM_FROM.includes(raw.dmFrom as DmFrom)) out.dmFrom = raw.dmFrom as DmFrom;
	if (isLevel(raw.roomLevel)) out.roomLevel = raw.roomLevel;
	if (isLevel(raw.dmLevel)) out.dmLevel = raw.dmLevel;
	if ('avatars' in raw) out.avatars = onOff(raw.avatars, out.avatars);
	if ('clock24' in raw) out.clock24 = onOff(raw.clock24, out.clock24);
	if ('sounds' in raw) out.sounds = onOff(raw.sounds, out.sounds);
	if ('gifAutoplay' in raw) out.gifAutoplay = onOff(raw.gifAutoplay, out.gifAutoplay);
	return out;
}

export const LEVEL_WORDS: Record<Level, string> = {
	all: 'All messages',
	highlights: 'Highlights',
	mentions: 'Mentions and replies',
	nothing: 'Nothing'
};

/** Mute lengths offered beside a room. `forever` is "until I turn it back on". */
export const MUTES = [
	{ value: '1h', label: 'For 1 hour' },
	{ value: '8h', label: 'For 8 hours' },
	{ value: 'tomorrow', label: 'Until tomorrow' },
	{ value: 'forever', label: 'Until I turn it back on' }
] as const;
export type MuteChoice = (typeof MUTES)[number]['value'] | 'off';

/** When a mute ends, as stored: an ISO time, 'forever', or null for no mute. */
export function muteUntil(choice: unknown, now = new Date()): string | null | undefined {
	if (choice === 'off') return null;
	if (choice === 'forever') return 'forever';
	if (choice === '1h') return new Date(now.getTime() + 3_600_000).toISOString();
	if (choice === '8h') return new Date(now.getTime() + 8 * 3_600_000).toISOString();
	if (choice === 'tomorrow') {
		const t = new Date(now);
		t.setUTCDate(t.getUTCDate() + 1);
		t.setUTCHours(8, 0, 0, 0);
		return t.toISOString();
	}
	return undefined;
}

/** Is a stored mute still on? */
export const muted = (until: string | null | undefined, now = new Date()): boolean =>
	until === 'forever' || (!!until && until > now.toISOString());

// ---------- what a level lets through (build B delivers; docs/REFERENCE.md "Team chat") ----------

/** What a message is to the person it may notify. */
export type ChatReach = 'mention' | 'reply' | 'announcement' | 'pinned' | 'plain';

/**
 * Does a level let this reach through? Mentions and replies pass at every level but Nothing;
 * Highlights adds announcements and pinned messages; All adds every plain message. A mute holds
 * all of it back while it lasts (the caller checks `muted()` first). Pure.
 */
export function levelPasses(level: Level, reach: ChatReach): boolean {
	if (level === 'nothing') return false;
	if (reach === 'mention' || reach === 'reply') return true;
	if (reach === 'announcement' || reach === 'pinned')
		return level === 'all' || level === 'highlights';
	return level === 'all';
}

/** The level that governs one room: its own choice, else the default for DMs or for rooms. */
export function levelFor(
	prefs: Pick<ChatPrefs, 'roomLevel' | 'dmLevel'>,
	room: { level: Level | null } | undefined,
	isDm: boolean
): Level {
	return room?.level ?? (isDm ? prefs.dmLevel : prefs.roomLevel);
}

// ---------- the settings menu ----------

export interface SettingsSection {
	key: string;
	label: string;
	icon: string;
	group: 'you' | 'leaders';
	/** One plain line under the section's heading. */
	lede: string;
}

export const SECTIONS: readonly SettingsSection[] = [
	{
		key: 'profile',
		label: 'My profile',
		icon: 'user',
		group: 'you',
		lede: 'How the team sees you in chat.'
	},
	{
		key: 'privacy',
		label: 'Privacy and DMs',
		icon: 'lock',
		group: 'you',
		lede: 'Who sees you online and who may message you.'
	},
	{
		key: 'notifications',
		label: 'Notifications',
		icon: 'bell',
		group: 'you',
		lede: 'What should reach you from each room.'
	},
	{
		key: 'appearance',
		label: 'Appearance',
		icon: 'eye',
		group: 'you',
		lede: 'How messages look on your screens.'
	},
	{
		key: 'accessibility',
		label: 'Accessibility',
		icon: 'accessibility',
		group: 'you',
		lede: 'Motion, GIFs and room to breathe.'
	},
	{
		key: 'voice',
		label: 'Voice',
		icon: 'mic',
		group: 'you',
		lede: 'Your microphone, speaker and talk key.'
	},
	{
		key: 'keybinds',
		label: 'Keybinds',
		icon: 'keyboard',
		group: 'you',
		lede: 'Keys that work anywhere in chat.'
	},
	{
		key: 'overview',
		label: 'Overview',
		icon: 'info',
		group: 'leaders',
		lede: 'A room’s name and its topic line.'
	},
	{
		key: 'rooms',
		label: 'Rooms',
		icon: 'list',
		group: 'leaders',
		lede: 'Make rooms, put them in order and archive them.'
	},
	{ key: 'emoji', label: 'Emoji', icon: 'smile', group: 'leaders', lede: 'The team’s own emoji.' },
	{
		key: 'gifs',
		label: 'GIF shelf',
		icon: 'image',
		group: 'leaders',
		lede: 'GIFs the whole team can pick from.'
	},
	{
		key: 'moderation',
		label: 'Moderation',
		icon: 'flag',
		group: 'leaders',
		lede: 'Reports and hidden messages.'
	},
	{
		key: 'voicecap',
		label: 'Voice cap',
		icon: 'gauge',
		group: 'leaders',
		lede: 'How many voice minutes the month allows.'
	},
	{
		key: 'hub',
		label: 'Hub lines and tools',
		icon: 'bolt',
		group: 'leaders',
		lede: 'What the Hub posts, incoming webhooks and workflows.'
	}
];

export const sectionOf = (key: string | undefined): SettingsSection | undefined =>
	SECTIONS.find((s) => s.key === key);

/** Keys that work in chat, shown on Keybinds and in the "?" sheet. */
export const KEYBINDS: readonly { keys: string[]; does: string }[] = [
	{ keys: ['Ctrl', 'K'], does: 'Jump to a room or person' },
	{ keys: ['Enter'], does: 'Send (with a mouse and keyboard)' },
	{ keys: ['Shift', 'Enter'], does: 'New line' },
	{ keys: ['Ctrl', 'B'], does: 'Bold the selected words' },
	{ keys: ['Ctrl', 'I'], does: 'Italic the selected words' },
	{ keys: ['Esc'], does: 'Close a picker, sheet or reply' },
	{ keys: ['@'], does: 'Mention someone in the room' },
	{ keys: ['?'], does: 'Show these keys (outside the message field)' }
];

/**
 * Polls and files from the + sheet, on since build A2 (2026-12-05). Off, their buttons are not
 * drawn at all: never a "Coming soon" button.
 */
export const A2_FEATURES = { poll: true, files: true } as const;

// ---------- formatting inside a message ----------

/** A run of text with its marks: bold, italic, inline code, a spoiler, and quote lines. */
export interface Span {
	v: string;
	bold?: boolean;
	italic?: boolean;
	code?: boolean;
	spoiler?: boolean;
}

/**
 * Formatting marks a person can type: **bold**, *italic* or _italic_, `code`, ||spoiler||. Marks
 * must open and close on the same line and hold something; anything else stays as typed. Code
 * holds its words exactly (nothing inside it is a mark). Drawn as Svelte elements, never {@html}.
 */
export function formatSpans(text: string): Span[] {
	const out: Span[] = [];
	const push = (s: Span) => {
		const last = out.at(-1);
		if (
			last &&
			!!last.bold === !!s.bold &&
			!!last.italic === !!s.italic &&
			!!last.code === !!s.code &&
			!!last.spoiler === !!s.spoiler
		)
			last.v += s.v;
		else if (s.v) out.push({ ...s });
	};
	const walk = (t: string, marks: Omit<Span, 'v'>) => {
		const re =
			/`([^`\n]+)`|\|\|([^\n|](?:[^\n]*?[^\n|])?)\|\||\*\*([^\s*](?:[^\n]*?[^\s*])?)\*\*|(?<![\w*])\*([^\s*](?:[^\n*]*?[^\s*])?)\*(?![\w*])|(?<![\w_])_([^\s_](?:[^\n_]*?[^\s_])?)_(?![\w_])/g;
		let at = 0;
		for (const m of t.matchAll(re)) {
			const start = m.index ?? 0;
			if (start > at) push({ ...marks, v: t.slice(at, start) });
			if (m[1] !== undefined) push({ ...marks, code: true, v: m[1] });
			else if (m[2] !== undefined) walk(m[2], { ...marks, spoiler: true });
			else if (m[3] !== undefined) walk(m[3], { ...marks, bold: true });
			else walk(m[4] ?? m[5] ?? '', { ...marks, italic: true });
			at = start + m[0].length;
		}
		if (at < t.length) push({ ...marks, v: t.slice(at) });
	};
	walk(text, {});
	return out;
}

/** One line of a message: quoted (starts with "> ") or not, and its words. */
export function quoteLines(body: string): { quote: boolean; text: string }[] {
	return body.split('\n').map((line) => {
		const q = /^> ?(.*)$/.exec(line);
		return q ? { quote: true, text: q[1] } : { quote: false, text: line };
	});
}

/** The words of a message without its marks: for previews ("Sam: nice") and the reply line. */
export function plainWords(body: string): string {
	return quoteLines(body)
		.map((l) =>
			formatSpans(l.text)
				.map((s) => (s.spoiler ? '▒▒▒' : s.v))
				.join('')
		)
		.join(' ')
		.replace(/\[(gif|giphy):[^\]]+\]/g, 'GIF')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Wrap the selected part of `text` in a mark (Ctrl+B, Ctrl+I); with nothing selected, the pair. */
export function wrapSelection(
	text: string,
	start: number,
	end: number,
	mark: '**' | '*' | '`' | '||'
): { text: string; start: number; end: number } {
	const inner = text.slice(start, end);
	const next = `${text.slice(0, start)}${mark}${inner}${mark}${text.slice(end)}`;
	return { text: next, start: start + mark.length, end: end + mark.length };
}

// ---------- the reply line on a message ----------

/** The message a reply answers, as a screen gets it: first name and first words, or "Picture". */
export interface RefView {
	id: number;
	who: string;
	words: string;
	picture: boolean;
	/** The original was taken down or hidden: the line says so and leads nowhere. */
	gone: boolean;
}

// ---------- the picker's GIF words ----------

/** The playing category tiles on the GIFs tab when no words are typed, after Favourites and Trending. */
export const GIF_WORDS = ['thank you', 'amen', 'yes', 'nice work', 'good morning', 'oops'] as const;

/** A favourite: a shelf GIF (`gif:<id>`) or a Giphy GIF (`giphy:<ref>`). */
export function isFavRef(v: unknown): v is string {
	if (typeof v !== 'string' || v.length > 340) return false;
	if (/^gif:g_[a-z0-9]{6,24}$/.test(v)) return true;
	const g = /^giphy:(.+)$/.exec(v);
	return !!g && GIPHY_REF_RE.test(g[1]) && !!giphyPicture(g[1]);
}

/** Alt text on a picture: plain words, one line, at most 300 characters. Never written by AI. */
export const MAX_ALT = 300;
export function cleanAlt(raw: unknown): string {
	return (
		(typeof raw === 'string' ? raw : '')
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u001f\u007f]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, MAX_ALT)
	);
}

/** A draft as stored: at most a message's length, kept as typed. */
export const MAX_DRAFT = 1000;
