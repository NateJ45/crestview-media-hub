// "Centred" in the signed-in areas means the middle of the window, not of the panel: the panel
// sits left of the right rail (and right of a guide's tree), so its own middle is off to the right. This
// action measures how far an element's middle is from the window's and keeps it in
// `--screen-shift` on the node, for the CSS to take off. With `'margins'` it measures the node's
// margin box instead (the room it is centred in by its margins, for a `page-col narrow` column;
// its parent may be `display: contents` and have no box to measure), so moving the node with its
// margins does not move what is measured. Until it has run, pages use `--screen-early`, the frame's
// own share of the distance (app.css), so nothing slides sideways when the page wakes.
// DESIGN.md "Page aside" (document pages) and "page-col narrow" (a centred single column).
export function screenShift(node: HTMLElement, box: 'self' | 'margins' = 'self') {
	let last = Number.NaN;
	const update = () => {
		const r = node.getBoundingClientRect();
		let left = r.left;
		let right = r.right;
		if (box === 'margins') {
			const cs = getComputedStyle(node);
			left -= parseFloat(cs.marginLeft) || 0;
			right += parseFloat(cs.marginRight) || 0;
		}
		const next = Math.round((left + right) / 2 - document.documentElement.clientWidth / 2);
		if (next === last) return;
		last = next;
		node.style.setProperty('--screen-shift', `${next}px`);
	};
	update();
	const ro = new ResizeObserver(update);
	ro.observe(node);
	ro.observe(document.documentElement);
	// A column capped by max-width keeps its size when the panel changes (the sidebar folding),
	// so also watch the nearest ancestor that has a box of its own.
	let up = node.parentElement;
	while (up && getComputedStyle(up).display === 'contents') up = up.parentElement;
	if (up) ro.observe(up);
	return { destroy: () => ro.disconnect() };
}
