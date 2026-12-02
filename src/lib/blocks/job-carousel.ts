// Pure maths for the jobs carousel (JobCardsCarousel.svelte): a row of big job names with the
// current one centred and its neighbours faded either side. No DOM here, so it can be tested.

/** Wrap an index into 0..total-1 (Previous on the first job goes to the last). */
export function wrapIndex(i: number, total: number): number {
	if (total <= 0 || !Number.isFinite(i)) return 0;
	const n = Math.trunc(i);
	return ((n % total) + total) % total;
}

/**
 * How far to move the row of names so name `i` sits in the middle of the window.
 * `lefts` and `widths` are each name's offset and width inside the row; `win` is the window's
 * width. Never moves the first name right of centre or the last name left of it by more than
 * the window allows, so the row is always centred on the current name.
 */
export function stripShift(
	lefts: readonly number[],
	widths: readonly number[],
	i: number,
	win: number
): number {
	if (!lefts.length || !(win > 0)) return 0;
	const k = Math.min(lefts.length - 1, Math.max(0, Math.trunc(i)));
	return Math.round(win / 2 - (lefts[k] + (widths[k] ?? 0) / 2));
}

/** A finished sideways swipe: -1 (back), 1 (forward) or 0 (not a swipe: too short or too steep). */
export function swipeStep(dx: number, dy: number, min = 48): -1 | 0 | 1 {
	if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 0;
	if (Math.abs(dx) < min || Math.abs(dx) < Math.abs(dy) * 1.2) return 0;
	return dx < 0 ? 1 : -1;
}

/** The clip-path a newly chosen picture opens from: a wipe from the side the visitor moved to. */
export function revealFrom(dir: number): string {
	return dir < 0 ? 'inset(0% 100% 0% 0% round 28px)' : 'inset(0% 0% 0% 100% round 28px)';
}
