// Reading progress, the pure side (docs/REFERENCE.md "Reading progress"): the words for a percent, when a
// page counts as read, and the done/total figures per kind on Progress. Only ever the reader's
// own numbers. "Not started" is a calm word, never red; nothing here expires or counts down.

/** At or past this the page counts as read (the last lines often never reach the top). */
export const READ_AT_PERCENT = 95;

/** "Pick up where you left off" shows only past this block (the first screen is no help). */
export const RESUME_FROM_BLOCK = 3;

export interface Reading {
	pageId: string;
	percent: number;
	atBlock: number;
	updatedAt: string;
	readAt: string | null;
}

/** A whole percent from 0 to 100, or null for anything that is not a number. */
export function clampPercent(v: unknown): number | null {
	const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
	if (!Number.isFinite(n)) return null;
	return Math.max(0, Math.min(100, Math.round(n)));
}

/** A block index from 0 to 9999, or null. */
export function clampBlock(v: unknown): number | null {
	const n = typeof v === 'number' ? v : NaN;
	if (!Number.isInteger(n) || n < 0) return null;
	return Math.min(n, 9999);
}

export const isRead = (r: Pick<Reading, 'percent' | 'readAt'> | null | undefined): boolean =>
	!!r && (r.readAt !== null || r.percent >= READ_AT_PERCENT);

/** "Not started", "37% read" or "Read". */
export function readWord(r: Pick<Reading, 'percent' | 'readAt'> | null | undefined): string {
	if (isRead(r)) return 'Read';
	if (!r || r.percent <= 0) return 'Not started';
	return `${r.percent}% read`;
}

/** Whether a returning reader should be offered "Pick up where you left off". */
export const offerResume = (r: Reading | null | undefined): boolean =>
	!!r && !isRead(r) && r.atBlock >= RESUME_FROM_BLOCK;

/**
 * The guide to offer in "Hop back in": the one read most recently that is started but not
 * read, among the live guides given (course lessons are left to their course).
 */
export function guideToResume(
	reading: readonly Reading[],
	guides: readonly { id: string; slug: string; title: string; summary?: string }[]
): { slug: string; title: string; summary: string; percent: number; at: string } | null {
	const byId = new Map(guides.map((g) => [g.id, g]));
	const r = [...reading]
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
		.find((x) => byId.has(x.pageId) && x.percent > 0 && !isRead(x));
	if (!r) return null;
	const g = byId.get(r.pageId)!;
	return {
		slug: g.slug,
		title: g.title,
		summary: g.summary ?? '',
		percent: r.percent,
		at: r.updatedAt
	};
}

export interface KindTotal {
	id: string;
	label: string;
	done: number;
	total: number;
	/** 0 to 100, whole. 0 when there is nothing of this kind. */
	percent: number;
}

/** One row of the "What you have done" card. Rows with nothing in them are left out. */
export function kindTotals(
	rows: readonly { id: string; label: string; done: number; total: number }[]
): KindTotal[] {
	return rows
		.filter((r) => r.total > 0)
		.map((r) => {
			const done = Math.min(r.done, r.total);
			return { ...r, done, percent: Math.round((done / r.total) * 100) };
		});
}

/** Everything across the kinds, for the one figure at the top of the card. */
export function overall(rows: readonly KindTotal[]): {
	done: number;
	total: number;
	percent: number;
} {
	const done = rows.reduce((n, r) => n + r.done, 0);
	const total = rows.reduce((n, r) => n + r.total, 0);
	return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}
