// Arriving at /#jobs (a Dock link from another page, an old /jobs address): the home hero adds
// its pin and runway after the browser has already jumped, which moves every section down.
// Hold the section in place while the page is still growing, and let go the moment the visitor
// scrolls, taps or types, or after a few seconds.

const LET_GO = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
const HOLD_MS = 4000;

/** Keeps `#id` at the top while the layout settles. Returns the way to stop. */
export function keepAnchor(id: string): () => void {
	const el = document.getElementById(id);
	if (!el) return () => {};
	let last: number | null = null;
	let frame = 0;
	let stopped = false;
	const stop = () => {
		stopped = true;
		cancelAnimationFrame(frame);
		clearTimeout(timer);
		for (const type of LET_GO) removeEventListener(type, stop);
	};
	const check = () => {
		if (stopped) return;
		// Anything that moved it (the pin spacer, or ScrollTrigger putting the old scroll
		// position back) is undone; our own scroll leaves it where `last` says.
		if (Math.round(el.getBoundingClientRect().top) !== last) {
			el.scrollIntoView({ behavior: 'instant', block: 'start' });
			last = Math.round(el.getBoundingClientRect().top);
		}
		frame = requestAnimationFrame(check);
	};
	for (const type of LET_GO) addEventListener(type, stop, { passive: true });
	const timer = setTimeout(stop, HOLD_MS);
	check();
	return stop;
}
