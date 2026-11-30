// Where the popover goes: beside the thing it describes, never over it. Pure (place.spec.ts).
import type { Place } from './types.js';

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface Screen {
	w: number;
	h: number;
	/** What the sticky rail and the tab bar take from the top and the bottom. */
	top: number;
	bottom: number;
}

export interface Placed {
	x: number;
	y: number;
	side: Place | 'sheet-bottom' | 'sheet-top' | 'centre';
	/** The part of the target that is lit (cut short only when it cannot all be left clear). */
	spot: Rect | null;
}

export const GAP = 14;
export const EDGE = 8;

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export function overlaps(a: Rect, b: Rect): boolean {
	return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Cut a rectangle to a horizontal band of the screen. */
function band(r: Rect, top: number, bottom: number): Rect {
	const y = Math.max(r.y, top);
	const end = Math.min(r.y + r.h, bottom);
	return { x: r.x, y, w: r.w, h: Math.max(0, end - y) };
}

export function centred(pop: { w: number; h: number }, screen: Screen): Placed {
	return {
		x: Math.max(EDGE, (screen.w - pop.w) / 2),
		y: Math.max(EDGE, (screen.h - pop.h) / 2),
		side: 'centre',
		spot: null
	};
}

/** Phones: a sheet above the tab bar, or at the top when the target is where the sheet goes. */
export function placeSheet(target: Rect, pop: { w: number; h: number }, screen: Screen): Placed {
	const x = Math.max(EDGE, (screen.w - pop.w) / 2);
	const low = screen.h - screen.bottom - EDGE - pop.h;
	// A target inside the tab bar itself: the sheet sits just above the bar.
	if (target.y + target.h + EDGE <= low || target.y >= low + pop.h) {
		return { x, y: low, side: 'sheet-bottom', spot: target };
	}
	const high = screen.top + EDGE;
	if (target.y >= high + pop.h + EDGE) return { x, y: high, side: 'sheet-top', spot: target };
	// Too tall to leave room either way: keep the sheet low and light what shows above it.
	return {
		x,
		y: low,
		side: 'sheet-bottom',
		spot: band(target, Math.max(0, screen.top), low - EDGE)
	};
}

export function placeBeside(
	target: Rect,
	pop: { w: number; h: number },
	screen: Screen,
	prefer: Place = 'bottom'
): Placed {
	const sides: Place[] = [...new Set<Place>([prefer, 'bottom', 'top', 'right', 'left'])];
	const alongX = clamp(target.x + target.w / 2 - pop.w / 2, EDGE, screen.w - pop.w - EDGE);
	const alongY = clamp(target.y, EDGE, screen.h - pop.h - EDGE);
	for (const side of sides) {
		const at =
			side === 'bottom'
				? { x: alongX, y: target.y + target.h + GAP }
				: side === 'top'
					? { x: alongX, y: target.y - GAP - pop.h }
					: side === 'right'
						? { x: target.x + target.w + GAP, y: alongY }
						: { x: target.x - GAP - pop.w, y: alongY };
		const fits =
			at.x >= EDGE &&
			at.y >= EDGE &&
			at.x + pop.w <= screen.w - EDGE &&
			at.y + pop.h <= screen.h - EDGE;
		if (fits) return { ...at, side, spot: target };
	}
	// A target that fills the screen: the popover takes the bottom, the light stops above it.
	const y = screen.h - pop.h - EDGE;
	return {
		x: clamp(target.x + target.w - pop.w - GAP, EDGE, screen.w - pop.w - EDGE),
		y,
		side: 'bottom',
		spot: band(target, Math.max(0, screen.top), y - GAP)
	};
}

/**
 * A tip's spot: the first side where it fits on screen and covers none of `avoid` (headers,
 * controls and cards beside the target). Null when every side lands on something: the tip is
 * skipped, never drawn over work.
 */
export function placeClear(
	target: Rect,
	pop: { w: number; h: number },
	screen: Screen,
	prefer: Place,
	avoid: Rect[]
): Placed | null {
	const sides: Place[] = [...new Set<Place>([prefer, 'bottom', 'top', 'right', 'left'])];
	const alongX = clamp(target.x + target.w / 2 - pop.w / 2, EDGE, screen.w - pop.w - EDGE);
	const alongY = clamp(target.y, EDGE, screen.h - pop.h - EDGE);
	for (const side of sides) {
		const at =
			side === 'bottom'
				? { x: alongX, y: target.y + target.h + GAP }
				: side === 'top'
					? { x: alongX, y: target.y - GAP - pop.h }
					: side === 'right'
						? { x: target.x + target.w + GAP, y: alongY }
						: { x: target.x - GAP - pop.w, y: alongY };
		const box = { x: at.x, y: at.y, w: pop.w, h: pop.h };
		const fits =
			at.x >= EDGE &&
			at.y >= screen.top + EDGE &&
			at.x + pop.w <= screen.w - EDGE &&
			at.y + pop.h <= screen.h - screen.bottom - EDGE;
		if (fits && !avoid.some((a) => overlaps(box, a))) return { ...at, side, spot: target };
	}
	return null;
}

/**
 * How far the page should scroll (positive: down) so the target is on screen with room for the
 * popover. 0 when it already is.
 */
export function scrollNeeded(
	target: Rect,
	pop: { h: number },
	screen: Screen,
	sheet: boolean
): number {
	const top = screen.top + EDGE;
	const bottom = screen.h - screen.bottom - EDGE - (sheet ? pop.h + EDGE : 0);
	if (target.y >= top && target.y + target.h <= bottom) return 0;
	const room = bottom - top;
	// Fits: sit it a third of the way down the room. Too tall: its top at the top.
	if (target.h <= room) return Math.round(target.y - (top + (room - target.h) / 3));
	return Math.round(target.y - top);
}
