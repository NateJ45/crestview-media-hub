// A row that scrolls sideways (chips, stations) fades on each edge that has more beyond it, so a
// half-cut chip reads as "scroll" and nothing fades when everything fits. A Svelte action:
// <div use:edgeFade>. Sets the mask on the element itself, so no class has to be styled.
const FADE = '1.75rem';

export function edgeFade(node: HTMLElement, opts: { left?: boolean } = {}) {
	// `left: false` for a table with a sticky first column: only the right edge fades.
	const leftOk = opts.left !== false;
	const set = () => {
		const more = node.scrollWidth - node.clientWidth > 2;
		const left = leftOk && more && node.scrollLeft > 2;
		const right = more && node.scrollLeft + node.clientWidth < node.scrollWidth - 2;
		const mask =
			left || right
				? `linear-gradient(to right, ${left ? 'transparent' : '#000'}, #000 ${left ? FADE : '0'}, #000 calc(100% - ${right ? FADE : '0'}), ${right ? 'transparent' : '#000'})`
				: '';
		node.style.maskImage = mask;
		node.style.webkitMaskImage = mask;
	};
	set();
	node.addEventListener('scroll', set, { passive: true });
	const ro = new ResizeObserver(set);
	ro.observe(node);
	return {
		destroy() {
			node.removeEventListener('scroll', set);
			ro.disconnect();
		}
	};
}
