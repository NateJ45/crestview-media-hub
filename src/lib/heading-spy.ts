// Which section of a guide or lesson is on screen, for the "On this page" list
// (docs/DESIGN.md "Contents rail follows your reading"). The current section is the last heading
// whose top has passed a line `top` px below the window's top (under the top rail). An
// IntersectionObserver with that line as the root's top edge wakes us only when a heading
// crosses it, so nothing runs on every scroll frame; `scrollend` catches a jump (a contents link,
// Home, End) that carries headings past the line without ever touching it.

/** The heading the reader is in: the last of `tops` at or above `top`, else the first. Pure, so
 *  the rule is tested without a browser. `atEnd` (scrolled to the bottom) picks the last heading,
 *  so a short last section can still be marked. */
export function currentHeading(
	tops: { id: string; top: number }[],
	top: number,
	atEnd = false
): string {
	if (!tops.length) return '';
	if (atEnd) return tops[tops.length - 1].id;
	let active = '';
	for (const h of tops) {
		if (h.top <= top + 1) active = h.id;
		else break;
	}
	return active || tops[0].id;
}

/**
 * Watch the headings with these ids and call `onchange` with the current one (only when it
 * changes). Returns a stop function. Call it after the page has rendered. No
 * IntersectionObserver: marks the first heading and stops there.
 */
export function spyHeadings(ids: string[], onchange: (id: string) => void, top = 120): () => void {
	if (typeof document === 'undefined') return () => {};
	const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
	let last: string | null = null;
	const emit = (id: string) => {
		if (id === last) return;
		last = id;
		onchange(id);
	};
	if (!els.length) {
		emit('');
		return () => {};
	}
	const pick = () => {
		const root = document.scrollingElement ?? document.documentElement;
		const atEnd = root.scrollTop > 0 && root.scrollTop + innerHeight >= root.scrollHeight - 2;
		emit(
			currentHeading(
				els.map((el) => ({ id: el.id, top: el.getBoundingClientRect().top })),
				top,
				atEnd
			)
		);
	};
	pick();
	if (typeof IntersectionObserver !== 'function') return () => {};
	const io = new IntersectionObserver(pick, { rootMargin: `-${top}px 0px 0px 0px` });
	for (const el of els) io.observe(el);
	addEventListener('scrollend', pick, { passive: true });
	return () => {
		io.disconnect();
		removeEventListener('scrollend', pick);
	};
}

/** `spyHeadings` for an `$effect`: starts once the page has rendered (a microtask later) and
 *  returns the effect's cleanup, which also cancels a start that has not happened yet. */
export function spyAfterRender(ids: string[], onchange: (id: string) => void): () => void {
	let stop: (() => void) | null = null;
	let gone = false;
	queueMicrotask(() => {
		if (!gone) stop = spyHeadings(ids, onchange);
	});
	return () => {
		gone = true;
		stop?.();
	};
}
