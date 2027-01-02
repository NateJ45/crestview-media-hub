// Keeps the same part of a guide in front of someone when its words are swapped for the writing
// area and back (wiki/GuideWords): the nearest heading above the reading line is remembered by its
// words and its height on the screen, then the page is moved so that heading sits there again.
export interface Place {
	heading: string;
	/** Which heading with those words, when a guide repeats one. */
	nth: number;
	/** Its distance from the top of the window, in pixels. */
	top: number;
}

/** What scrolls around `el`: the page's own panel on a computer, the window on a phone. */
function scrollerOf(el: Element): Element | Window {
	for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
		const y = getComputedStyle(at).overflowY;
		if ((y === 'auto' || y === 'scroll') && at.scrollHeight > at.clientHeight) return at;
	}
	return window;
}

/** A heading's own words: a guide's has a "copy link" button beside them (`.h-text` is the words). */
const clean = (el: Element) =>
	((el.querySelector('.h-text') ?? el).textContent ?? '').replace(/\s+/g, ' ').trim();
const headings = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('h2, h3')];

const scrolled = (by: Element | Window) => (by instanceof Window ? by.scrollY : by.scrollTop) > 0;

/**
 * The heading being read under `root`: the last one above the reading line, or the first one just
 * under it. Null at the very top of the page, where the title should stay in view.
 */
export function placeIn(root: HTMLElement | null | undefined, line = 0.4): Place | null {
	if (!root) return null;
	const all = headings(root);
	if (!all.length || !scrolled(scrollerOf(all[0]))) return null;
	const above = all.filter((h) => h.getBoundingClientRect().top < window.innerHeight * line);
	const at = above.at(-1) ?? all[0];
	const heading = clean(at);
	return {
		heading,
		nth: Math.max(0, above.filter((h) => clean(h) === heading).length - 1),
		top: at.getBoundingClientRect().top
	};
}

/**
 * Moves the page so `place` is where it was. The new words may still be loading, so it looks again
 * each frame for a moment; a touch, a wheel or a key by the person ends it. Returns the clean-up.
 */
export function keepPlace(root: () => HTMLElement | null | undefined, place: Place | null) {
	if (!place) return () => {};
	// The writing area can be slow to arrive on a phone, so the time to settle starts once the
	// heading is there; after twenty seconds without it, leave the page alone.
	let until = performance.now() + 20_000;
	let seen = false;
	let frame = 0;
	let settled = 0;
	const stop = () => {
		cancelAnimationFrame(frame);
		for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
			window.removeEventListener(e, stop);
	};
	const look = () => {
		const node = root();
		const h = node && headings(node).filter((x) => clean(x) === place.heading)[place.nth];
		if (h) {
			if (!seen) {
				seen = true;
				until = performance.now() + 3000;
			}
			const by = h.getBoundingClientRect().top - place.top;
			if (Math.abs(by) > 1) {
				scrollerOf(h).scrollBy({ top: by, behavior: 'instant' });
				settled = 0;
			} else settled += 1;
		}
		// Ten still frames: pictures and fonts above it have taken their room.
		if (settled < 10 && performance.now() < until) frame = requestAnimationFrame(look);
		else stop();
	};
	for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
		window.addEventListener(e, stop, { passive: true });
	frame = requestAnimationFrame(look);
	return stop;
}
