// The reading tracker (docs/REFERENCE.md "Reading progress"): a Svelte action on the element around a
// guide's or lesson's body (BlockBody). It works out how far down the body the reader has got
// and which block is at the top of the screen, and saves both now and then to
// POST /my/learn/reading (JSON, never a person field: the server uses the signed-in person).
// Blocks are the direct children of BlockBody's `.wb`, so a place survives text size changes.
// Nothing is kept in localStorage.

export interface TrackerOptions {
	page: string;
	/** The course slug for a course lesson; absent for a guide. */
	course?: string | null;
	/** The furthest point already stored, so the bar never goes backwards. */
	start?: number;
	/** The place already stored: kept until the reader scrolls on this visit. */
	startBlock?: number;
	/** Told the furthest percent whenever it grows. */
	onProgress?: (percent: number) => void;
}

const SAVE_EVERY_MS = 5000;
/** The sticky header covers about this much at the top. */
const TOP_OFFSET = 96;

export const blocksIn = (node: HTMLElement): HTMLElement[] =>
	[...(node.querySelector('.wb')?.children ?? [])] as HTMLElement[];

/** Index of the first block still showing below the header. */
export function topBlock(blocks: readonly HTMLElement[], offset = TOP_OFFSET): number {
	const i = blocks.findIndex((b) => b.getBoundingClientRect().bottom > offset);
	return i < 0 ? Math.max(0, blocks.length - 1) : i;
}

/** How far the bottom of the screen has gone through the body, 0 to 100. */
export function percentThrough(node: HTMLElement, viewport = window.innerHeight): number {
	const r = node.getBoundingClientRect();
	if (r.height <= 0) return 0;
	const seen = (viewport - r.top) / r.height;
	return Math.max(0, Math.min(100, Math.round(seen * 100)));
}

export function readingTracker(node: HTMLElement, options: TrackerOptions) {
	let opts = options;
	let best = opts.start ?? 0;
	let block = opts.startBlock ?? 0;
	let moved = false;
	let dirty = false;
	let lastSent = '';

	const payload = () =>
		JSON.stringify({ page: opts.page, course: opts.course ?? null, percent: best, block });

	// Opening a page and leaving it without scrolling must not lose the place from last time,
	// so the place moves only once the reader scrolls; the first look only counts what fits.
	function measure(scrolled: boolean) {
		const p = percentThrough(node);
		if (scrolled) {
			moved = true;
			block = topBlock(blocksIn(node));
			dirty = true;
		}
		if (p > best) {
			best = p;
			opts.onProgress?.(best);
			dirty = true;
		}
	}

	function send(beacon = false) {
		if (!dirty) return;
		const body = payload();
		if (body === lastSent) return;
		dirty = false;
		lastSent = body;
		if (beacon && navigator.sendBeacon) {
			navigator.sendBeacon('/my/learn/reading', new Blob([body], { type: 'application/json' }));
			return;
		}
		fetch('/my/learn/reading', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body,
			keepalive: true
		}).catch(() => {
			// Offline or signed out: try again on the next save.
			lastSent = '';
			dirty = true;
		});
	}

	let frame = 0;
	const onScroll = () => {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			measure(true);
		});
	};
	const onHide = () => {
		if (document.visibilityState === 'hidden') send(true);
	};
	const onPageHide = () => send(true);

	// The first save waits a moment, so a page opened and closed at once is not counted.
	const timer = setInterval(() => send(), SAVE_EVERY_MS);
	window.addEventListener('scroll', onScroll, { passive: true });
	window.addEventListener('resize', onScroll, { passive: true });
	document.addEventListener('visibilitychange', onHide);
	window.addEventListener('pagehide', onPageHide);
	const first = setTimeout(() => measure(false), 1500);

	return {
		update(next: TrackerOptions) {
			if (next.page !== opts.page) {
				// Moved to another page in place: save the old one, start the new one.
				send(true);
				best = next.start ?? 0;
				block = next.startBlock ?? 0;
				moved = false;
				lastSent = '';
				dirty = false;
			}
			opts = next;
		},
		destroy() {
			send(true);
			clearInterval(timer);
			clearTimeout(first);
			if (frame) cancelAnimationFrame(frame);
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onScroll);
			document.removeEventListener('visibilitychange', onHide);
			window.removeEventListener('pagehide', onPageHide);
		}
	};
}

/** Scroll a block into view below the header and move focus to it (for "Pick up"). */
export function goToBlock(node: HTMLElement, index: number, reduced: boolean) {
	const el = blocksIn(node)[index];
	if (!el) return;
	const y = el.getBoundingClientRect().top + window.scrollY - TOP_OFFSET;
	window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
	el.setAttribute('tabindex', '-1');
	el.focus({ preventScroll: true });
	el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true });
}
