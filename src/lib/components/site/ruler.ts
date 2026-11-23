// Pure helpers for the Dock's section-progress ruler (docs/DESIGN.md "Public shell").

export const RULER_TICKS = 33;
/** How tall the active tick grows (a scaleY on a 5px tick). */
export const RULER_PEAK = 3.6;
const FALLOFF = 0.9;

/** How far down the page, 0 to 1. A page that does not scroll is 0. */
export function scrollProgress(scrollY: number, scrollHeight: number, innerHeight: number): number {
	const room = scrollHeight - innerHeight;
	if (!(room > 0)) return 0;
	return Math.min(1, Math.max(0, scrollY / room));
}

/** The tick that marks this progress: round(progress x (count - 1)). */
export function activeTick(progress: number, count = RULER_TICKS): number {
	return Math.round(Math.min(1, Math.max(0, progress)) * (count - 1));
}

/** scaleY for every tick: 1 far away, RULER_PEAK at the active one, tapering exp(-d x 0.9). */
export function tickScales(active: number, count = RULER_TICKS): number[] {
	return Array.from(
		{ length: count },
		(_, i) => 1 + (RULER_PEAK - 1) * Math.exp(-Math.abs(i - active) * FALLOFF)
	);
}

export interface HeadingPos {
	text: string;
	top: number;
}

/**
 * The section name: the last `h2` whose top is above 40% of the viewport, or the page `h1`
 * (the fallback) when none has been passed yet. Headings come in document order.
 */
export function pickSection(h2s: HeadingPos[], viewportHeight: number, fallback: string): string {
	let name = '';
	for (const h of h2s) {
		if (h.top < viewportHeight * 0.4 && h.text.trim()) name = h.text.trim();
	}
	return name || fallback.trim();
}
