// The social desk's sermon clip picker (docs/SOCIAL-PLAN.md step 2, docs/REFERENCE.md "Social desk"): the
// week's sermon link and the clip marks on it. Pure rules only, shared by the server
// (src/lib/server/social-clips.ts) and the pages, so they are tested on their own
// (social-clips.spec.ts). Calm words: nothing here is red or counts anyone.

export const CLIP_LIMITS = {
	minSeconds: 1,
	maxSeconds: 180,
	hook: 160,
	note: 300,
	link: 500,
	title: 120
} as const;

/**
 * Seconds from "m:ss", "h:mm:ss" or plain seconds ("95"). null when it is not a time. Minutes
 * and seconds after the first part must be under 60.
 */
export function parseTime(raw: unknown): number | null {
	const t = String(raw ?? '').trim();
	if (!t) return null;
	if (/^\d{1,6}$/.test(t)) return Number(t);
	const m = /^(?:(\d{1,3}):)?(\d{1,3}):(\d{2})$/.exec(t);
	if (!m) return null;
	const [h, min, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
	if (s > 59) return null;
	if (m[1] !== undefined && min > 59) return null;
	return h * 3600 + min * 60 + s;
}

/** "12:34", or "1:02:03" from an hour up. */
export function formatTime(seconds: number): string {
	const s = Math.max(0, Math.floor(seconds));
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const ss = String(s % 60).padStart(2, '0');
	return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** "12:34 to 13:10". */
export const rangeWords = (start: number, end: number) =>
	`${formatTime(start)} to ${formatTime(end)}`;

/** "34 seconds", "1 minute 5 seconds". */
export function lengthWords(seconds: number): string {
	const m = Math.floor(seconds / 60);
	const s = seconds % 60;
	const sec = `${s} ${s === 1 ? 'second' : 'seconds'}`;
	if (!m) return sec;
	const min = `${m} ${m === 1 ? 'minute' : 'minutes'}`;
	return s ? `${min} ${sec}` : min;
}

export type ClipProblem = 'start' | 'end' | 'order' | 'short' | 'long' | 'hook' | 'note';

export const CLIP_PROBLEM_WORDS: Record<ClipProblem, string> = {
	start: 'Add where the clip starts, like 12:34.',
	end: 'Add where the clip ends, like 13:10.',
	order: 'The clip has to end after it starts.',
	short: `A clip is at least ${CLIP_LIMITS.minSeconds} second long.`,
	long: `Keep a clip to ${CLIP_LIMITS.maxSeconds / 60} minutes or less.`,
	hook: `Add the line that hooks, up to ${CLIP_LIMITS.hook} letters.`,
	note: `Keep the note short (up to ${CLIP_LIMITS.note} letters).`
};

const oneLine = (v: unknown) =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.trim();

export interface ClipInput {
	start: number;
	end: number;
	hook: string;
	note: string;
}

/** Check the "Mark a clip" form. The first problem comes back; it never throws. */
export function cleanClip(
	raw: Record<string, unknown>
): { ok: true; value: ClipInput } | { ok: false; problem: ClipProblem } {
	const start = parseTime(raw.start);
	if (start === null) return { ok: false, problem: 'start' };
	const end = parseTime(raw.end);
	if (end === null) return { ok: false, problem: 'end' };
	if (end <= start) return { ok: false, problem: 'order' };
	const length = end - start;
	if (length < CLIP_LIMITS.minSeconds) return { ok: false, problem: 'short' };
	if (length > CLIP_LIMITS.maxSeconds) return { ok: false, problem: 'long' };
	const hook = oneLine(raw.hook);
	if (!hook || hook.length > CLIP_LIMITS.hook) return { ok: false, problem: 'hook' };
	const note = oneLine(raw.note);
	if (note.length > CLIP_LIMITS.note) return { ok: false, problem: 'note' };
	return { ok: true, value: { start, end, hook, note } };
}

export type SermonProblem = 'link' | 'title';

export const SERMON_PROBLEM_WORDS: Record<SermonProblem, string> = {
	link: 'The sermon link has to start with https:// (up to 500 letters).',
	title: `Keep the title short (up to ${CLIP_LIMITS.title} letters).`
};

export interface SermonInput {
	link: string;
	title: string;
}

/** Check the sermon form: an https link and an optional title. */
export function cleanSermon(
	raw: Record<string, unknown>
): { ok: true; value: SermonInput } | { ok: false; problem: SermonProblem } {
	const link = String(raw.link ?? '').trim();
	if (!link || link.length > CLIP_LIMITS.link || !/^https:\/\//i.test(link))
		return { ok: false, problem: 'link' };
	let url: URL;
	try {
		url = new URL(link);
	} catch {
		return { ok: false, problem: 'link' };
	}
	if (url.protocol !== 'https:' || !url.hostname) return { ok: false, problem: 'link' };
	const title = oneLine(raw.title);
	if (title.length > CLIP_LIMITS.title) return { ok: false, problem: 'title' };
	return { ok: true, value: { link, title } };
}

const YOUTUBE = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);

/**
 * The sermon link opened at a moment: `t=<seconds>` is added for YouTube links only (the only
 * stream host we know the shape of); any other link comes back as it was.
 */
export function linkAt(link: string, start: number): string {
	try {
		const url = new URL(link);
		if (!YOUTUBE.has(url.hostname.toLowerCase())) return link;
		url.searchParams.set('t', String(Math.max(0, Math.floor(start))));
		return url.toString();
	} catch {
		return link;
	}
}

/** Does `linkAt` know how to jump in this link? (The button says "Open at 12:34" or "Open the sermon".) */
export const canJump = (link: string) => linkAt(link, 1) !== link;

/** The words and tone of a clip's OK lamp: neutral while waiting, never red. */
export function okLamp(ok: boolean): { tone: 'ok' | 'neutral'; words: string } {
	return ok
		? { tone: 'ok', words: 'Preacher OK' }
		: { tone: 'neutral', words: "Waiting for the preacher's OK" };
}

/** A post title from a clip's hook: one line, trimmed to the post title limit (120). */
export function titleFromHook(hook: string, max = 120): string {
	const t = oneLine(hook);
	return t.length <= max ? t : `${t.slice(0, max - 3).trimEnd()}...`;
}

/** Where clip marks come from, in one line under the panel. */
export const CLIP_HINT =
	'One sermon feeds the whole week. About five marks is plenty, and some teams post clips a week later.';
