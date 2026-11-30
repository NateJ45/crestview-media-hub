// Maths for the hub glimpse's desktop stage (DESIGN.md "Hub glimpse"): one sticky stage in a
// tall track; how far the track has scrolled picks the screen and fills its progress line.
// Pure, so the numbers are tested without a browser.

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

/**
 * Progress 0..1 through the track. `top` is the track's viewport top, `stick` the sticky offset
 * (the stage sticks when top reaches it), `height` the track height and `stage` the stage height.
 */
export function trackProgress(top: number, stick: number, height: number, stage: number): number {
	const scrollable = height - stage;
	if (!(scrollable > 0)) return 0;
	return clamp01((stick - top) / scrollable);
}

/** The screen (0-based) that progress `p` falls in, for `n` screens; 0 when there are none. */
export function screenAt(p: number, n: number): number {
	if (!(n > 0)) return 0;
	return Math.min(n - 1, Math.floor(clamp01(p) * n));
}

/** How far through its own screen progress `p` is, 0..1 (the active item's progress line). */
export function screenProgress(p: number, n: number): number {
	if (!(n > 0)) return 0;
	const q = clamp01(p) * n;
	return clamp01(q - Math.floor(Math.min(q, n - 1)));
}

/**
 * The window scroll position that shows screen `i` just after it starts (a hair in, so its line
 * begins empty and the screen is the active one).
 */
export function scrollTargetFor(
	i: number,
	n: number,
	trackTopAbs: number,
	stick: number,
	scrollable: number
): number {
	if (!(n > 0)) return trackTopAbs - stick;
	return trackTopAbs - stick + ((i + 0.02) / n) * Math.max(0, scrollable);
}
