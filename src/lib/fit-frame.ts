// A live page keeps its control strip as the last row of a frame that ends above the tab bar,
// so the strip never covers content: the content above it scrolls inside the frame.
// `fitFrame` sets the frame's height to what is left of the window under its own top edge.
// docs/DESIGN.md "Fixed strips never cover content".
export function fitFrame(node: HTMLElement, on: boolean = true) {
	let active = on;
	const fit = () => {
		if (!active) {
			node.style.removeProperty('--fit-h');
			return;
		}
		const tabs = document.querySelector<HTMLElement>('.tabs');
		const tabsH = tabs && getComputedStyle(tabs).display !== 'none' ? tabs.offsetHeight : 0;
		const top = node.getBoundingClientRect().top + window.scrollY;
		const gutter = parseFloat(getComputedStyle(node).rowGap) || 12;
		const frame = window.innerWidth >= 1024 ? 10 : 0;
		node.style.setProperty(
			'--fit-h',
			`${Math.max(320, Math.round(window.innerHeight - top - tabsH - gutter - frame))}px`
		);
	};
	fit();
	addEventListener('resize', fit);
	const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
	ro?.observe(document.body);
	// Text size changes the rail and the tab bar without resizing the window.
	const mo = new MutationObserver(fit);
	mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text'] });
	return {
		update(v: boolean) {
			active = v;
			fit();
		},
		destroy() {
			removeEventListener('resize', fit);
			ro?.disconnect();
			mo.disconnect();
		}
	};
}
