// A background refresh of the frame waits for a quiet moment (docs/PERFORMANCE.md "The frame
// answers the press"). Re-reading the bell or the live clock re-runs the whole team or leaders
// layout load (`invalidate`), and a press that lands while that is in flight makes SvelteKit
// load the layout AND the page in one request: measured live, 400 to 1,500 ms instead of about
// 150. So those refreshes go through `whenQuiet`: not while a page is on its way, and only once
// nobody has pressed, typed or touched for a moment. Tested in quiet.spec.ts.

/** How long to keep waiting: 0 when the last press is at least `quietMs` old. */
export function quietWait(now: number, lastActive: number, quietMs: number): number {
	return Math.max(0, lastActive + quietMs - now);
}

export interface QuietDeps {
	now: () => number;
	setTimeout: (fn: () => void, ms: number) => unknown;
	clearTimeout: (id: unknown) => void;
	/** When the person last pressed, typed or touched. */
	lastActive: () => number;
	/** A page is on its way. */
	busy: () => boolean;
}

/**
 * Run `fn` once the person has been still for `quietMs` (counted from this call at the
 * earliest) and no page is on its way; gives up
 * (never runs) after `giveUpMs` of a person who keeps going, because each page they open brings
 * its own fresh data. Returns a cancel.
 */
export function runWhenQuiet(
	deps: QuietDeps,
	fn: () => void,
	quietMs: number,
	giveUpMs = 30_000
): () => void {
	const start = deps.now();
	let timer: unknown = null;
	let done = false;
	const check = () => {
		if (done) return;
		const now = deps.now();
		// The ask itself counts as the first moment: coming back to the window is when a person
		// is most likely to press something, so it always waits at least `quietMs`.
		const wait = deps.busy()
			? quietMs
			: quietWait(now, Math.max(start, deps.lastActive()), quietMs);
		if (wait <= 0) {
			done = true;
			fn();
		} else if (now - start + wait > giveUpMs) {
			done = true;
		} else {
			timer = deps.setTimeout(check, wait);
		}
	};
	timer = deps.setTimeout(check, quietMs);
	return () => {
		done = true;
		if (timer !== null) deps.clearTimeout(timer);
	};
}

let last = 0;
let watching = false;
let pending = () => false;

function watch() {
	if (watching || typeof document === 'undefined') return;
	watching = true;
	const mark = () => (last = Date.now());
	for (const type of ['pointerdown', 'keydown', 'touchstart'])
		document.addEventListener(type, mark, { capture: true, passive: true });
}

/** The frame tells this module how to see a page on its way (`navigating.to` in `$app/state`). */
export function setQuietBusy(busy: () => boolean): void {
	pending = busy;
}

/** In the browser: run `fn` in a quiet moment (see `runWhenQuiet`). Returns a cancel. */
export function whenQuiet(fn: () => void, quietMs = 2500, giveUpMs = 30_000): () => void {
	if (typeof window === 'undefined') return () => {};
	watch();
	return runWhenQuiet(
		{
			now: () => Date.now(),
			setTimeout: (f, ms) => window.setTimeout(f, ms),
			clearTimeout: (id) => window.clearTimeout(id as number),
			lastActive: () => last,
			busy: () => pending()
		},
		fn,
		quietMs,
		giveUpMs
	);
}
