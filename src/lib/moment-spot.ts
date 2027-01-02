// Where a celebration may be drawn (docs/DESIGN.md "The earned moment"). On the two pages that are
// about how you are doing (the Academy's home and Progress) it is part of the page from the first
// paint. Everywhere else in the Academy it is a small card over the page, so it waits for a quiet
// moment and for a place that lies over nothing anybody could press; with no such place it keeps
// for the home page. Pure, so the rule is tested without a browser.

export interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** No press, key or scroll for this long: they are reading, not on their way to a button. */
export const QUIET_MS = 2500;
/** On screen for less than this, it has not been seen. */
export const SEEN_MS = 1500;
/** Room kept round the card, so a near miss does not land on it either. */
export const SPOT_GAP = 8;

/** 'page': the page shows it itself. 'over': the floating card may. null: not an Academy page. */
export function momentPlace(path: string): 'page' | 'over' | null {
	if (path === '/my/learn' || path === '/my/learn/progress') return 'page';
	return path.startsWith('/my/learn/') ? 'over' : null;
}

/** Does the card lie over nothing that can be pressed? */
export function spotFree(card: Box, pressable: readonly Box[], gap = SPOT_GAP): boolean {
	return !pressable.some(
		(p) =>
			// A box with no size is not on the screen.
			p.right > p.left &&
			p.bottom > p.top &&
			p.left < card.right + gap &&
			p.right > card.left - gap &&
			p.top < card.bottom + gap &&
			p.bottom > card.top - gap
	);
}

const PRESSABLE =
	'a[href], button, input, select, textarea, summary, label[for], video, iframe, [role="button"], [role="slider"], [role="switch"], [role="option"], [tabindex="0"]';

/** Everything in view that can be pressed, for `spotFree`. */
export function pressBoxes(doc: Document = document): Box[] {
	const out: Box[] = [];
	for (const el of doc.querySelectorAll(PRESSABLE)) {
		if (el.closest('[data-moment]')) continue;
		const r = el.getBoundingClientRect();
		if (r.width && r.height && r.bottom > 0 && r.top < innerHeight) out.push(r);
	}
	return out;
}
