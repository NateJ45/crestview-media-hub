// The social desk's week planner (docs/SOCIAL-PLAN.md, docs/REFERENCE.md "Social desk"): post cards on a
// board per week. Pure rules only, shared by the server (src/lib/server/social.ts) and the
// pages, so they are tested on their own (social.spec.ts). The hub plans, drafts, checks and
// records; the poster publishes in Meta's own apps. Calm states only: nothing here is red,
// counts down or compares people.
import type { ChecklistKey } from './social-lists.js';

export type PostFormat =
	'quote' | 'clip' | 'carousel' | 'photo-dump' | 'spotlight' | 'event' | 'other';
export type PostState = 'idea' | 'making' | 'ready' | 'posted';
export type Platform = 'instagram' | 'facebook' | 'tiktok' | 'both';
/** Which account a card belongs to: the church's own, or the youth account (docs/REFERENCE.md "Social desk"). */
export type Account = 'main' | 'youth';
export const ACCOUNTS: readonly Account[] = ['main', 'youth'];
export const isAccount = (v: unknown): v is Account => v === 'main' || v === 'youth';

export interface FormatDef {
	key: PostFormat;
	label: string;
	/** One plain line on what it is. */
	hint: string;
	/** The checklist the maker ticks (the social lists, `/admin/content/social`). */
	checklist: ChecklistKey | null;
	/** How many a full week usually has (the "This week's mix" line). 0 = only when needed. */
	usual: number;
}

export const FORMATS: readonly FormatDef[] = [
	{
		key: 'quote',
		label: 'Sermon quote',
		hint: 'One line from Sunday, on our quote graphic.',
		checklist: 'graphic',
		usual: 1
	},
	{
		key: 'clip',
		label: 'Vertical clip',
		hint: 'A short upright video: a sermon moment or a slice of Sunday.',
		checklist: 'reel',
		usual: 3
	},
	{
		key: 'carousel',
		label: 'Carousel',
		hint: 'A few slides that walk through one idea.',
		checklist: 'carousel',
		usual: 1
	},
	{
		key: 'photo-dump',
		label: 'Photo dump',
		hint: 'A handful of the best pictures from Sunday or an event.',
		checklist: 'photo-dump',
		usual: 1
	},
	{
		key: 'spotlight',
		label: 'Spotlight',
		hint: 'A volunteer or a ministry, in their own words.',
		checklist: 'reel',
		usual: 1
	},
	{
		key: 'event',
		label: 'Event post',
		hint: 'Something coming up: what, when, where and how to come.',
		checklist: 'event',
		usual: 1
	},
	{ key: 'other', label: 'Something else', hint: 'Any other post.', checklist: null, usual: 0 }
];

export const formatDef = (key: string): FormatDef =>
	FORMATS.find((f) => f.key === key) ?? FORMATS[FORMATS.length - 1];
export const isFormat = (v: unknown): v is PostFormat => FORMATS.some((f) => f.key === v);

export const PLATFORMS: readonly { key: Platform; label: string }[] = [
	{ key: 'both', label: 'Instagram and Facebook' },
	{ key: 'instagram', label: 'Instagram' },
	{ key: 'facebook', label: 'Facebook' }
];
export const isPlatform = (v: unknown): v is Platform => PLATFORMS.some((p) => p.key === v);

/** Where a post may go, per account: Main never TikTok, Youth never Facebook. */
export const PLATFORMS_FOR: Record<Account, readonly { key: Platform; label: string }[]> = {
	main: PLATFORMS,
	youth: [
		{ key: 'both', label: 'Instagram and TikTok' },
		{ key: 'instagram', label: 'Instagram' },
		{ key: 'tiktok', label: 'TikTok' }
	]
};
export const isPlatformFor = (v: unknown, account: Account): v is Platform =>
	PLATFORMS_FOR[account].some((p) => p.key === v);
export const platformWords = (p: Platform, account: Account = 'main') =>
	PLATFORMS_FOR[account].find((x) => x.key === p)?.label ?? (p === 'tiktok' ? 'TikTok' : '');

export interface StateDef {
	key: PostState;
	label: string;
	hint: string;
	/** A key in #lib/semantics.ts (icon and hue beside the word). */
	sem: string;
}

export const STATES: readonly StateDef[] = [
	{ key: 'idea', label: 'Idea', hint: 'Anyone can add one', sem: 'social-idea' },
	{ key: 'making', label: 'Being made', hint: 'Someone is on it', sem: 'social-making' },
	{
		key: 'ready',
		label: 'Ready to post',
		hint: 'Checked and cleared to post',
		sem: 'social-ready'
	},
	{ key: 'posted', label: 'Posted', hint: 'Out on Instagram or Facebook', sem: 'social-posted' }
];
export const isState = (v: unknown): v is PostState => STATES.some((s) => s.key === v);
export const stateWords = (s: PostState) => STATES.find((x) => x.key === s)?.label ?? s;

// ---------- weeks ----------

const DAY_MS = 86_400_000;
const isIso = (s: unknown): s is string =>
	typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function addDays(iso: string, n: number): string {
	return new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** The Monday of the week a date falls in (boards run Monday to Sunday). */
export function weekOf(iso: string): string {
	const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = Sunday
	return addDays(iso, -((dow + 6) % 7));
}

/** A week asked for in the address, or this week when it is missing or not a date. */
export function weekFrom(raw: string | null | undefined, today: string): string {
	return isIso(raw) ? weekOf(raw) : weekOf(today);
}

/** The seven days of a week, Monday first. */
export const weekDays = (week: string): string[] =>
	Array.from({ length: 7 }, (_, i) => addDays(week, i));

export const nextWeek = (week: string) => addDays(week, 7);
export const prevWeek = (week: string) => addDays(week, -7);

const MONTHS = [
	'January',
	'February',
	'March',
	'April',
	'May',
	'June',
	'July',
	'August',
	'September',
	'October',
	'November',
	'December'
];
const monthOf = (iso: string) => MONTHS[Number(iso.slice(5, 7)) - 1];
const dayOf = (iso: string) => Number(iso.slice(8, 10));

/** "December 1 to 7", or "November 30 to December 6" across a month. */
export function weekWords(week: string): string {
	const end = addDays(week, 6);
	return monthOf(week) === monthOf(end)
		? `${monthOf(week)} ${dayOf(week)} to ${dayOf(end)}`
		: `${monthOf(week)} ${dayOf(week)} to ${monthOf(end)} ${dayOf(end)}`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Tue 1" for a day on the board. */
export function dayWords(iso: string): string {
	return `${WEEKDAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()]} ${dayOf(iso)}`;
}

// ---------- post cards ----------

export interface SocialPost {
	id: string;
	week: string;
	day: string | null;
	format: PostFormat;
	platform: Platform;
	title: string;
	state: PostState;
	/** Rota name of the person making it, or null. Pages show the first name only. */
	maker: string | null;
	caption: string;
	nextStep: string;
	/** Media library ids, in the order they go out. */
	media: string[];
	/** Checklist step ids ticked by the maker. */
	ticks: string[];
	/** The sermon clip mark this post was made from (src/lib/social-clips.ts), or null. */
	clipId: string | null;
	/** A format from the format library (later); the board's own format is `format`. */
	formatKey: string | null;
	/** The week it was first planned in, when carried over. */
	carriedFrom: string | null;
	/** The shoot this post asked for on the shoot board, or null. */
	shootId: string | null;
	/** Main (the church's account) or youth. Fixed when the card is made. */
	account: Account;
	// Youth only (all null or '' on a Main card).
	/** When a youth creator pressed "Ask for a check", and who (rota name). */
	checkAskedAt: string | null;
	checkAskedBy: string | null;
	/** When an approver checked who is in the pictures, and who. */
	peopleCheckedAt: string | null;
	peopleCheckedBy: string | null;
	approvedAt: string | null;
	approvedBy: string | null;
	/** The approver's short "needs a change" note ('' when none). */
	changeNote: string;
	takenDownAt: string | null;
	takenDownBy: string | null;
	takenDownReason: string | null;
	postedAt: string | null;
	postedBy: string | null;
	createdBy: string;
	createdAt: string;
	updatedBy: string;
	updatedAt: string;
}

export const POST_LIMITS = { title: 120, caption: 2200, nextStep: 200, media: 20 } as const;

export type PostProblem =
	'title' | 'format' | 'platform' | 'day' | 'caption' | 'next-step' | 'media' | 'posted-media';

export const POST_PROBLEM_WORDS: Record<PostProblem, string> = {
	title: `Give the post a short name (up to ${POST_LIMITS.title} letters).`,
	format: 'Pick what kind of post it is.',
	platform: 'Pick where it goes.',
	day: 'Pick a day in this week, or any day.',
	caption: `The caption can be up to ${POST_LIMITS.caption} letters (Instagram's own limit).`,
	'next-step': `Keep the next step short (up to ${POST_LIMITS.nextStep} letters).`,
	media: `A post can carry up to ${POST_LIMITS.media} pictures or clips.`,
	'posted-media':
		'This post is already up, so only pictures and clips cleared for posting can be added to it.'
};

const oneLine = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();

export interface NewPostInput {
	title: string;
	format: PostFormat;
	platform: Platform;
	day: string | null;
}

/** Check what the "Add an idea" form sent. The day must fall in the week (or be empty). */
export function cleanNewPost(
	raw: Record<string, unknown>,
	week: string,
	account: Account = 'main'
): { ok: true; value: NewPostInput } | { ok: false; problem: PostProblem } {
	const title = oneLine(raw.title);
	if (!title || title.length > POST_LIMITS.title) return { ok: false, problem: 'title' };
	if (!isFormat(raw.format)) return { ok: false, problem: 'format' };
	const platform = raw.platform === undefined || raw.platform === '' ? 'both' : raw.platform;
	if (!isPlatformFor(platform, account)) return { ok: false, problem: 'platform' };
	const day = raw.day ? String(raw.day) : null;
	if (day && !weekDays(week).includes(day)) return { ok: false, problem: 'day' };
	return { ok: true, value: { title, format: raw.format, platform, day } };
}

export interface PostEdit extends NewPostInput {
	caption: string;
	nextStep: string;
	media: string[];
}

const MEDIA_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Check the post card's edit form. Media ids keep their order, without repeats. */
export function cleanPostEdit(
	raw: Record<string, unknown> & { media?: unknown },
	week: string,
	account: Account = 'main'
): { ok: true; value: PostEdit } | { ok: false; problem: PostProblem } {
	const base = cleanNewPost(raw, week, account);
	if (!base.ok) return base;
	const caption = String(raw.caption ?? '')
		.replace(/\r\n/g, '\n')
		.trim();
	if (caption.length > POST_LIMITS.caption) return { ok: false, problem: 'caption' };
	const nextStep = oneLine(raw.nextStep);
	if (nextStep.length > POST_LIMITS.nextStep) return { ok: false, problem: 'next-step' };
	const list = Array.isArray(raw.media) ? raw.media.map(String) : [];
	const media = [...new Set(list.map((s) => s.trim()).filter((s) => MEDIA_ID.test(s)))];
	if (media.length > POST_LIMITS.media) return { ok: false, problem: 'media' };
	return { ok: true, value: { ...base.value, caption, nextStep, media } };
}

// ---------- moves ----------

export type MoveProblem =
	'not-allowed' | 'manage-only' | 'not-safe' | 'needs-ok' | 'same' | 'missing';

export const MOVE_WORDS: Record<MoveProblem, string> = {
	'not-allowed': 'A post moves one step at a time.',
	'manage-only': 'Only a leader marks a post as posted.',
	'not-safe': 'Something on this post is not cleared to post yet. The post card says what.',
	'needs-ok': "This clip needs the preacher's OK before it can be ready.",
	same: 'It is already there.',
	missing: 'That post is not on the board any more. Reload to see the latest.'
};

const ORDER: PostState[] = ['idea', 'making', 'ready', 'posted'];

/**
 * May a post go from one state to another? One step forward or back, except that anyone can
 * put an idea straight back from Ready. Posted, and taking Posted back, need `social.manage`.
 * Ready (and Posted) need the safe-to-post check to pass, and a card made from a sermon clip
 * also needs the preacher's OK (`clipOk`, true for any card that is not a clip). A posted card
 * that is no longer safe can still go back.
 */
export function moveCheck(
	from: PostState,
	to: PostState,
	opts: { manage: boolean; safe: boolean; clipOk?: boolean }
): MoveProblem | null {
	if (from === to) return 'same';
	const step = ORDER.indexOf(to) - ORDER.indexOf(from);
	if (Math.abs(step) !== 1) return 'not-allowed';
	if ((to === 'posted' || from === 'posted') && !opts.manage) return 'manage-only';
	if (step > 0 && (to === 'ready' || to === 'posted')) {
		if (opts.clipOk === false) return 'needs-ok';
		if (!opts.safe) return 'not-safe';
	}
	return null;
}

/** The forward move a card's main button offers, if any. */
export function nextState(s: PostState): PostState | null {
	const i = ORDER.indexOf(s);
	return i >= 0 && i < ORDER.length - 1 ? ORDER[i + 1] : null;
}
export function prevState(s: PostState): PostState | null {
	const i = ORDER.indexOf(s);
	return i > 0 ? ORDER[i - 1] : null;
}

export const MOVE_BUTTON: Record<PostState, string> = {
	idea: 'Back to ideas',
	making: "I'm making it",
	ready: 'Ready to post',
	posted: 'Mark as posted'
};

// ---------- the week at a glance ----------

/** "Posted this week": yes once one post on the board is marked Posted. Never red, no streak. */
export function postedThisWeek(posts: readonly Pick<SocialPost, 'state'>[]): boolean {
	return posts.some((p) => p.state === 'posted');
}

/** The words and tone of the "Posted this week" line: yes (ok) or not yet (neutral, never red). */
export function postedLine(posted: boolean): { tone: 'ok' | 'neutral'; words: string } {
	return posted
		? { tone: 'ok', words: 'Posted this week: yes' }
		: { tone: 'neutral', words: 'Posted this week: not yet' };
}

export interface MixLine {
	key: PostFormat;
	label: string;
	planned: number;
	usual: number;
}

/** How many of each usual format the week has, beside how many a full week usually has. */
export function weekMix(posts: readonly Pick<SocialPost, 'format'>[]): MixLine[] {
	return FORMATS.filter((f) => f.usual > 0 || posts.some((p) => p.format === f.key)).map((f) => ({
		key: f.key,
		label: f.label,
		planned: posts.filter((p) => p.format === f.key).length,
		usual: f.usual
	}));
}

/** May this post move on to next week? Anything not yet posted. */
export const canCarry = (p: Pick<SocialPost, 'state'>) => p.state !== 'posted';

/** Where a carried card lands: the same weekday next week, or any day. */
export function carried(p: Pick<SocialPost, 'week' | 'day' | 'carriedFrom'>): {
	week: string;
	day: string | null;
	carriedFrom: string;
} {
	return {
		week: nextWeek(p.week),
		day: p.day ? addDays(p.day, 7) : null,
		carriedFrom: p.carriedFrom ?? p.week
	};
}

/** Checklist progress words for a card: "3 of 7 checked", or null with no checklist. */
export function ticksWords(ticked: readonly string[], steps: readonly { id: string }[]) {
	if (!steps.length) return null;
	const done = steps.filter((s) => ticked.includes(s.id)).length;
	return { done, total: steps.length, words: `${done} of ${steps.length} checked` };
}

/** The first name of a rota name: what volunteers see of each other. */
export const firstOf = (rota: string | null | undefined) =>
	(rota ?? '').trim().split(/\s+/)[0] ?? '';

// ---------- safe to post ----------

/** Why one media item may not go out yet. Never names a person or says who is under 18. */
export type SafeReason = 'missing' | 'archived' | 'description' | 'release' | 'approver' | 'hold';

export const SAFE_WORDS: Record<SafeReason, string> = {
	missing: 'is no longer in the media library.',
	archived: 'has been archived in the media library.',
	description: 'needs a description in the media library first.',
	release: 'has no photo release ticked yet.',
	approver: 'needs the name of who approved it.',
	hold: 'is on hold until a leader checks the people in it.'
};

export interface MediaFacts {
	status: 'active' | 'archived';
	alt: string;
	releaseOnFile: boolean;
	releaseBy: string;
	/** Held for an under-18 in it (website or social consent, or named in the words). */
	held: boolean;
}

/** The first thing stopping one item, in the order a coordinator would fix them. */
export function safeReason(m: MediaFacts | null): SafeReason | null {
	if (!m) return 'missing';
	if (m.status !== 'active') return 'archived';
	if (!m.releaseOnFile) return 'release';
	if (!m.releaseBy.trim()) return 'approver';
	if (!m.alt.trim()) return 'description';
	if (m.held) return 'hold';
	return null;
}

export interface SafeProblem {
	id: string;
	reason: SafeReason;
	words: string;
}

/** Calm reminder shown beside every caption box. */
export const CAPTION_REMINDER =
	'Never name a child in a caption, a tag or the words on a picture. First names of adults only, and only with their OK.';

// ---------- shoot drafts ----------

/**
 * A starting shot list for a shoot drafted from a post, per board format. Our own plain words,
 * generic on purpose. A card planned from the format library (`format_key`) uses that format's
 * editable shot list instead (`shootBrief`'s `shots`); this is the fallback.
 */
const SHOT_LISTS: Record<PostFormat, readonly string[]> = {
	quote: [
		'A calm wide shot of the room before people arrive',
		'A few close details: hands, a Bible, a coffee cup',
		'Faces only where the person has a release on file'
	],
	clip: [
		'Shoot vertical, phone held upright',
		'The crowd point of view: what a person in the seats sees and hears',
		'One quiet moment and one loud moment',
		'Hold each shot for ten seconds before and after the moment'
	],
	carousel: [
		'One clear shot for each slide, in the order they will go out',
		'The same light and the same distance for every slide',
		'A plain background for any slide that carries words'
	],
	'photo-dump': [
		'A wide shot to set the scene',
		'Detail shots: the food, the signs, the small things',
		'People mixing and laughing',
		'Faces only where the person has a release on file'
	],
	spotlight: [
		'The person at work or in their usual spot',
		'Their hands and what they are doing',
		'A short answer to one question, in their own words',
		'Ask before filming and check they are happy to be posted'
	],
	event: [
		'The place, the sign and the way in',
		'The setup before people arrive',
		'People arriving and being welcomed',
		'Shoot each moment upright and sideways, with gridlines on'
	],
	other: [
		'A wide shot to set the scene',
		'A few close details',
		'Shoot each moment upright and sideways, with gridlines on'
	]
};

/** The shot list for a format, one line each (the brief of a drafted shoot). */
export function shotListFor(format: string): string[] {
	return [...(SHOT_LISTS[format as PostFormat] ?? SHOT_LISTS.other)];
}

/**
 * The brief a drafted shoot carries: a line on what it is for, then the shot list: the library
 * format's own shots when the card came from one, else the board format's starting list.
 */
export function shootBrief(title: string, format: string, shots: readonly string[] = []): string {
	const lines = (shots.length ? [...shots] : shotListFor(format)).map((l) => `- ${l}`);
	return [`For the post: ${title}`, '', ...lines].join(String.fromCharCode(10));
}

/** Which shoot kind suits a post format: video for clips and spotlights, photo for most. */
export function shootKindFor(format: string): 'photo' | 'video' | 'both' {
	if (format === 'clip' || format === 'spotlight') return 'video';
	if (format === 'event') return 'both';
	return 'photo';
}
