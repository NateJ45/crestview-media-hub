// A press while one page turns into the next (DESIGN.md "A press is never lost").
//
// The browser draws a change (a new page, a sheet opening, a new theme) as pictures on top of
// everything, and the pictures took every press: on the live hub, with a finger at 390, a link
// pressed 80 to 305 ms after the new page was in place did nothing (2027-01-02). Now a press ends
// the change at once, and it counts for what is really under it. Two presses still do nothing:
//
//   - one on the same spot as the press that started the change. That is the second half of a
//     double-click, quick or slow, and it must not open something on the new page.
//   - one on the page itself before the new page has begun to show: it was meant for the old one.
//     The sidebar, the tab bar, the Dock and the header are on both pages, so a press there always
//     counts. A change that stays on its page has no old one, so there everything counts.
//
// Under reduced motion, or without view transitions, nothing is drawn over the page and this rests.

/** How long after the new page is in place the old one is what people see (app.css
 *  `--dur-page-out`, kept equal by press-through.spec.ts). */
export const NOT_YET_MS = 100;
/** Presses this close together are on one spot: a finger or a mouse is never quite still. */
export const SAME_SPOT_PX = 12;

type Spot = { x: number; y: number };

export const sameSpot = (a: Spot | null, b: Spot): boolean =>
	!!a && Math.hypot(a.x - b.x, a.y - b.y) <= SAME_SPOT_PX;

/** Whether a press made during a change counts. */
export function counts(press: {
	/** The browser's own count: 2 is the second half of a quick double-click. */
	clicks: number;
	/** On the spot of the press that started the change. */
	again: boolean;
	/** Outside `<main>`: on what both pages share. */
	inFrame: boolean;
	/** Milliseconds since the new page was in place (negative before that). */
	since: number;
}): boolean {
	if (press.clicks > 1 || press.again) return false;
	return press.inFrame || press.since >= NOT_YET_MS;
}

/** The change under way. */
let change: { vt: ViewTransition; placedAt: number; ended: boolean } | null = null;
/** Where the last press landed: the one that started the change, once there is one. */
let last: Spot | null = null;
/** The press that ended a change, until it becomes a click. */
let held: { spot: Spot; again: boolean; since: number } | null = null;

/** Tell the press helper about a change that has just begun. Call it at every place that starts one. */
export function watchChange(vt: ViewTransition, { samePage = false } = {}): void {
	const now = { vt, placedAt: samePage ? -Infinity : Infinity, ended: false };
	change = now;
	const placed = () => {
		if (!samePage) now.placedAt = performance.now();
	};
	const done = () => {
		if (change === now) change = null;
	};
	vt.updateCallbackDone.then(placed, placed);
	vt.finished.then(done, done);
	// Ending a change early is no fault, so its "was skipped" stays out of the console.
	vt.ready.catch((why) => {
		if (!now.ended) throw why;
	});
}

function pressed(e: PointerEvent): void {
	held = null;
	const spot = { x: e.clientX, y: e.clientY };
	const again = sameSpot(last, spot);
	// Kept for every press, one on the pictures too: it may be the press that starts the next change.
	last = spot;
	// The pictures belong to the root element, so a press that lands on them lands on <html>.
	if (!change || e.target !== document.documentElement) return;
	held = { spot, again, since: performance.now() - change.placedAt };
	change.ended = true;
	change.vt.skipTransition();
}

/** What a mouse press from `a` to `b` is a click on: the closest element that holds both ends. */
function under(a: Spot, b: Spot): Element | null {
	const from = document.elementFromPoint(a.x, a.y);
	let el = document.elementFromPoint(b.x, b.y);
	while (el && !el.contains(from)) el = el.parentElement;
	return el;
}

function clicked(e: MouseEvent): void {
	// Only the click of that press: a key or a script also makes clicks, with a count of 0.
	if (!held || !e.isTrusted || e.detail === 0) return;
	const { spot, again, since } = held;
	held = null;
	// A mouse click lands on <html>, where the press began. A tap is already on what is under it.
	const lost = e.target === document.documentElement;
	const el = lost ? under(spot, { x: e.clientX, y: e.clientY }) : (e.target as Element);
	if (!el) return;
	if (!counts({ clicks: e.detail, again, inFrame: !el.closest('main'), since })) {
		e.preventDefault();
		e.stopImmediatePropagation();
		return;
	}
	if (!lost) return;
	// The same keys held, so a link, a button and Ctrl+click behave as they always do.
	const { clientX, clientY, button, ctrlKey, metaKey, shiftKey, altKey } = e;
	el.closest<HTMLElement>('input, select, textarea')?.focus();
	el.dispatchEvent(
		new MouseEvent('click', {
			bubbles: true,
			cancelable: true,
			composed: true,
			view: window,
			detail: 1,
			clientX,
			clientY,
			button,
			ctrlKey,
			metaKey,
			shiftKey,
			altKey
		})
	);
}

// A page drawn ahead opens as a whole-page load (speculation.ts), and the browser starts that
// change itself: the page that leaves passes on where it was pressed, the one that comes reads it.
const SPOT_KEY = 'hub-press';

function leaves(e: PageSwapEvent): void {
	if (!e.viewTransition) return;
	try {
		sessionStorage.setItem(SPOT_KEY, JSON.stringify(last));
	} catch {
		/* storage refused: only a slow double-click is missed */
	}
}

function arrives(vt: ViewTransition | null): void {
	if (!vt) return;
	try {
		last = JSON.parse(sessionStorage.getItem(SPOT_KEY) ?? 'null') as Spot | null;
		sessionStorage.removeItem(SPOT_KEY);
	} catch {
		last = null;
	}
	watchChange(vt);
}

/** Listen for presses, for as long as the app runs (the root layout). Returns the clean-up. */
export function startPressThrough(): () => void {
	const on = new AbortController();
	const { signal } = on;
	addEventListener('pointerdown', pressed, { capture: true, signal });
	addEventListener('click', clicked, { capture: true, signal });
	addEventListener('pageswap', leaves, { signal });
	addEventListener('pagereveal', (e) => arrives(e.viewTransition), { signal });
	// A page not drawn ahead starts the app after its first paint, so the change is under way.
	arrives(document.activeViewTransition);
	return () => on.abort();
}
