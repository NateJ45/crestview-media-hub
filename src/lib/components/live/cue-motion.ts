// The one transition for a cue or an item changing in place on a live screen: a short rise and
// fade (170ms), or a plain fade under "reduce motion". Never moves the layout: the element is
// always inside a box of fixed height.
import { cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';
import { prefersReducedMotion } from '#lib/motion.js';

export function cueIn(_node: Element, { y = 10 }: { y?: number } = {}): TransitionConfig {
	const calm = prefersReducedMotion();
	return {
		duration: calm ? 120 : 170,
		easing: cubicOut,
		css: (t) => (calm ? `opacity: ${t}` : `opacity: ${t}; transform: translateY(${(1 - t) * y}px)`)
	};
}
