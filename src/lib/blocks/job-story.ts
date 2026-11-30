// Pure maths for the jobs story's sticky stage (JobCardsStory.svelte). The stage sticks while
// the page scrolls through a tall track; how far into the track decides which job shows.
// No DOM here, so the numbers can be tested.

/** Viewport height each job gets inside the track. */
export const JOB_SCROLL_VH = 60;

export function clampIndex(i: number, total: number): number {
	if (total <= 0 || !Number.isFinite(i)) return 0;
	return Math.min(total - 1, Math.max(0, Math.trunc(i)));
}

/**
 * Which job is current. `offset` is how far the page has scrolled past the point where the stage
 * sticks (negative before it, beyond `scrollable` after it); `scrollable` is the track height
 * minus the stage height. Each job owns an equal share.
 */
export function jobIndexAt(offset: number, scrollable: number, total: number): number {
	if (total <= 1 || !(scrollable > 0) || !Number.isFinite(offset)) return 0;
	return clampIndex(Math.floor((offset / scrollable) * total), total);
}

/** The offset (from where the stage sticks) that lands in the middle of job `i`'s share. */
export function anchorOffset(i: number, total: number, scrollable: number): number {
	if (total <= 0 || !(scrollable > 0)) return 0;
	return ((clampIndex(i, total) + 0.5) / total) * scrollable;
}

/** The index a `#job-<key>` hash points at, or -1. */
export function jobFromHash(hash: string, keys: readonly string[]): number {
	const m = /^#job-([a-z0-9-]+)$/i.exec(hash);
	return m ? keys.indexOf(m[1]) : -1;
}
