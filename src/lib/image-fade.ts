// Pictures fade in as they finish loading instead of popping in (DESIGN.md "Motion", "Pictures
// fade in"). One watcher for the whole app, started by the root layout: no component needs to
// do anything. A picture is only ever hidden while it has not loaded yet and nothing of it is
// on screen, so a half-drawn picture never blinks out; an error shows it at once (the browser's
// own broken-image state, or the alt text). CSS does the fade, so reduced motion shows pictures
// as they arrive. `data-no-fade` on a picture or any parent opts out (a picture with its own
// motion); so does a public hero (`data-vt-hero`), which the page transition carries over.

/** The attribute CSS keys on: set while a picture is waiting, removed once it has loaded. */
export const FADE_ATTR = 'data-img-wait';

/** The parts of an image this decides on, so it can be checked without a browser. */
export type FadeCandidate = {
	complete: boolean;
	/** Top of the picture relative to the viewport, and the viewport height. */
	top: number;
	bottom: number;
	viewport: number;
	/** True when the picture or a parent carries `data-no-fade`. */
	optedOut: boolean;
	/** True for pictures already in the page when the watcher starts (server-rendered). */
	initial: boolean;
};

/**
 * Should this picture be hidden until it loads? Never once it has loaded or failed (complete),
 * never when opted out, and, for pictures that were in the page before the script ran, only
 * when they are off screen (an on-screen one may already be partly drawn: hiding it would
 * blink).
 */
export function shouldFade(c: FadeCandidate): boolean {
	if (c.complete || c.optedOut) return false;
	if (!c.initial) return true;
	const onScreen = c.bottom > 0 && c.top < c.viewport;
	return !onScreen;
}

function candidate(img: HTMLImageElement, initial: boolean): FadeCandidate {
	const r = img.getBoundingClientRect();
	return {
		complete: img.complete,
		top: r.top,
		bottom: r.bottom,
		viewport: window.innerHeight,
		optedOut: !!img.closest('[data-no-fade], [data-vt-hero]'),
		initial
	};
}

function watch(img: HTMLImageElement, initial: boolean): void {
	if (img.hasAttribute(FADE_ATTR) || !shouldFade(candidate(img, initial))) return;
	img.setAttribute(FADE_ATTR, '');
	const done = () => img.removeAttribute(FADE_ATTR);
	img.addEventListener('load', done, { once: true });
	img.addEventListener('error', done, { once: true });
	// A picture that finished between the check and the listener still shows.
	if (img.complete) done();
}

/** Start watching the document. Returns a stop function. Browser only. */
export function startImageFade(root: ParentNode = document): () => void {
	for (const img of root.querySelectorAll('img')) watch(img, true);
	const mo = new MutationObserver((records) => {
		for (const r of records) {
			for (const n of r.addedNodes) {
				if (n instanceof HTMLImageElement) watch(n, false);
				else if (n instanceof Element)
					for (const img of n.querySelectorAll('img')) watch(img, false);
			}
			// A new src on a picture already in the page (a swapped photo) fades in too.
			if (r.type === 'attributes' && r.target instanceof HTMLImageElement) watch(r.target, false);
		}
	});
	mo.observe(document.body, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ['src', 'srcset']
	});
	return () => mo.disconnect();
}
