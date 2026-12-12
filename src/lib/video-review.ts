// Video review, the pure parts (docs/REFERENCE.md "Video review", DESIGN.md "Video review"): types, the
// words, time codes, comment cleaning and the scrub-bar marker layout. No bindings, so the
// browser and the server share it. Comments are plain text, drawn as text, never `{@html}`.

export type Decision = 'pending' | 'approved' | 'changes';

export interface ReviewVersion {
	id: string;
	reviewId: string;
	n: number;
	mediaId: string;
	note: string;
	createdAt: string;
	decision: Decision;
	/** First name of the leader who decided; never a full name. */
	decidedBy: string | null;
	decidedAt: string | null;
}

export interface ReviewComment {
	id: string;
	versionId: string;
	parentId: string | null;
	/** First name only. */
	who: string;
	mine: boolean;
	atMs: number | null;
	endMs: number | null;
	body: string;
	createdAt: string;
	resolved: boolean;
}

export interface Review {
	id: string;
	title: string;
	note: string;
	createdAt: string;
	updatedAt: string;
	versions: ReviewVersion[];
}

export const REVIEW_LIMITS = { title: 120, note: 600, body: 1000, versionNote: 300 } as const;

export type ReviewProblem =
	| 'no-title'
	| 'no-body'
	| 'bad-time'
	| 'missing'
	| 'not-video'
	| 'no-file'
	| 'decided'
	| 'not-latest';

export const REVIEW_PROBLEM_WORDS: Record<ReviewProblem, string> = {
	'no-title': 'Give the review a short title.',
	'no-body': 'Write a few words first.',
	'bad-time': 'That time is not inside the video.',
	missing: 'That is no longer there.',
	'not-video': 'Pick a video from the library, not a picture.',
	'no-file': 'Choose a video file first.',
	decided: 'That version already has an answer. Add a new version to ask again.',
	'not-latest': 'Only the newest version can be changed.'
};

export const DECISION_WORDS: Record<Decision, string> = {
	pending: 'Waiting for a look',
	approved: 'Approved',
	changes: 'Needs changes'
};

/** Short chip words beside a version, the icon and word always together (never colour alone). */
export const DECISION_CHIP: Record<Decision, string> = {
	pending: 'Waiting',
	approved: 'Approved',
	changes: 'Changes'
};

/** 83500 -> "1:23", 3725000 -> "1:02:05". Rounds down to the second. */
export function timecode(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	const ss = String(s).padStart(2, '0');
	return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** "1:23" or "83" or "1:02:05" to milliseconds; null when it is not a time. */
export function parseTimecode(text: string): number | null {
	const t = text.trim();
	if (!/^\d{1,3}(:\d{1,2}){0,2}(\.\d+)?$/.test(t)) return null;
	const parts = t.split(':').map(Number);
	let secs = 0;
	for (const p of parts) secs = secs * 60 + p;
	return Math.round(secs * 1000);
}

/** Plain text only: trims, folds runs of blank lines, strips control characters. */
export function cleanBody(raw: unknown, max: number = REVIEW_LIMITS.body): string {
	return String(raw ?? '')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
		.replace(/\r\n?/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim()
		.slice(0, max);
}

/**
 * A comment's time, checked against the video's length (when known). A range keeps start before
 * end. Returns null fields for a general comment (no time).
 */
export function cleanTimes(
	atRaw: unknown,
	endRaw: unknown,
	durationMs: number | null
): { ok: true; atMs: number | null; endMs: number | null } | { ok: false; problem: 'bad-time' } {
	const num = (v: unknown) => {
		if (v === null || v === undefined || v === '') return null;
		const n = Number(v);
		return Number.isFinite(n) ? Math.round(n) : NaN;
	};
	const at = num(atRaw);
	const end = num(endRaw);
	if (Number.isNaN(at) || Number.isNaN(end)) return { ok: false, problem: 'bad-time' };
	if (at === null)
		return end === null
			? { ok: true, atMs: null, endMs: null }
			: { ok: false, problem: 'bad-time' };
	// A little slack for a duration the file reports rounded down.
	const limit = durationMs ? durationMs + 1000 : Number.MAX_SAFE_INTEGER;
	if (at < 0 || at > limit) return { ok: false, problem: 'bad-time' };
	if (end === null) return { ok: true, atMs: at, endMs: null };
	if (end <= at || end > limit) return { ok: false, problem: 'bad-time' };
	return { ok: true, atMs: at, endMs: end };
}

/** Where a comment's marker sits on the scrub bar, 0 to 100 percent, and how wide a range is. */
export function markerSpan(
	c: Pick<ReviewComment, 'atMs' | 'endMs'>,
	durationMs: number
): { left: number; width: number } | null {
	if (c.atMs === null || durationMs <= 0) return null;
	const clamp = (v: number) => Math.min(100, Math.max(0, v));
	const left = clamp((c.atMs / durationMs) * 100);
	const width = c.endMs === null ? 0 : clamp(((c.endMs - c.atMs) / durationMs) * 100);
	return { left, width: Math.min(width, 100 - left) };
}

export interface Thread {
	top: ReviewComment;
	replies: ReviewComment[];
}

/** Top-level comments in video order (general ones last), each with its replies in time order. */
export function threadsOf(comments: ReviewComment[]): Thread[] {
	const tops = comments.filter((c) => !c.parentId);
	const by = new Map<string, ReviewComment[]>();
	for (const c of comments) {
		if (!c.parentId) continue;
		const list = by.get(c.parentId) ?? [];
		list.push(c);
		by.set(c.parentId, list);
	}
	tops.sort(
		(a, b) =>
			(a.atMs ?? Number.MAX_SAFE_INTEGER) - (b.atMs ?? Number.MAX_SAFE_INTEGER) ||
			a.createdAt.localeCompare(b.createdAt)
	);
	return tops.map((top) => ({
		top,
		replies: (by.get(top.id) ?? []).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
	}));
}

/** The comment whose moment is the latest one at or before `ms` (for "Now" highlighting). */
export function currentThread(threads: Thread[], ms: number): string | null {
	let found: string | null = null;
	for (const t of threads) {
		if (t.top.atMs !== null && t.top.atMs <= ms + 250) found = t.top.id;
	}
	return found;
}

/** The newest version's decision tells where the review stands. */
export function standing(versions: Pick<ReviewVersion, 'n' | 'decision'>[]): Decision {
	if (!versions.length) return 'pending';
	return [...versions].sort((a, b) => b.n - a.n)[0].decision;
}

/** What the social desk shows beside a post whose video has a review. */
export function reviewLine(d: Decision, version: number): string {
	if (d === 'approved') return `Version ${version} is approved`;
	if (d === 'changes') return `Version ${version} needs changes`;
	return `Version ${version} is waiting for a look`;
}

/** Keys the player answers (also listed in a visible help line). */
export const PLAYER_KEYS = [
	{ key: 'Space or K', does: 'Play or pause' },
	{ key: 'J / L', does: 'Back or forward 5 seconds' },
	{ key: 'Left / Right', does: 'Back or forward 1 second' },
	{ key: 'C', does: 'Comment at this moment' },
	{ key: '[ and ]', does: 'Jump to the previous or next comment' }
] as const;

/**
 * Approve with comments still open asks once (flow audit package 7): the question, or null when
 * nothing is open and Approve goes straight through. Counts only, never who wrote them.
 */
export function approvePrompt(openComments: number): { title: string; body: string } | null {
	if (openComments <= 0) return null;
	const n = openComments === 1 ? '1 comment' : `${openComments} comments`;
	return {
		title: `${n} still open: approve anyway?`,
		body: 'Approving keeps the comments. You can still resolve them, or take the approval back.'
	};
}
