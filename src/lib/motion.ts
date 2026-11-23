// The motion system (docs/DESIGN.md "Motion"). Page changes use the View Transitions API
// from the root layout; this module holds the pieces pages use: reduced-motion checks,
// shared-element names, the scroll reveal action and Svelte transition presets.
import { cubicOut } from 'svelte/easing';
import { crossfade, fade, type TransitionConfig } from 'svelte/transition';
import { flip, type AnimationConfig } from 'svelte/animate';

/** True when the reader asked for reduced motion (always false on the server). */
export function prefersReducedMotion(): boolean {
	return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * A view-transition-name for a shared element, safe to put in a style attribute:
 * `style:view-transition-name={vtName('sunday', card.id)}` on the card and the same on the
 * detail page's header. Names must be unique on a page, so key them by id.
 */
export function vtName(...parts: (string | number)[]): string {
	return parts
		.join('-')
		.toLowerCase()
		.replace(/[^a-z0-9-]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.replace(/^(\d)/, 'n$1');
}

/** Which way a page change goes, for the slide direction. */
export function navDirection(type: string, delta: number | undefined): 'back' | 'forward' {
	return type === 'popstate' && (delta ?? 0) < 0 ? 'back' : 'forward';
}

/**
 * Reveal on scroll: `use:reveal` or `use:reveal={{ index: i }}` for a short stagger.
 * Only elements that start below the fold are hidden first, so nothing on the first screen
 * flashes, and the hidden state is a transform plus opacity (no layout shift). Reduced
 * motion: does nothing.
 */
export function reveal(node: HTMLElement, opts: { index?: number } = {}) {
	if (prefersReducedMotion() || typeof IntersectionObserver !== 'function') return {};
	if (node.getBoundingClientRect().top < innerHeight * 0.92) return {};
	node.style.setProperty('--reveal-delay', `${Math.min(opts.index ?? 0, 6) * 50}ms`);
	node.dataset.reveal = 'pending';
	const io = new IntersectionObserver(
		(entries) => {
			for (const e of entries) {
				if (!e.isIntersecting) continue;
				node.dataset.reveal = 'in';
				io.disconnect();
			}
		},
		{ rootMargin: '0px 0px -8% 0px' }
	);
	io.observe(node);
	return { destroy: () => io.disconnect() };
}

/**
 * `animate:listFlip` on the direct child of a keyed `{#each}`: rows glide to their new place
 * when the list changes (200ms). Reduced motion: they jump, no movement.
 */
export function listFlip(
	node: Element,
	fromTo: { from: DOMRect; to: DOMRect },
	params: { duration?: number } = {}
): AnimationConfig {
	if (prefersReducedMotion()) return { duration: 0 };
	return flip(node, fromTo, { duration: 200, easing: cubicOut, ...params });
}

/**
 * A pair of transitions for a card that leaves one keyed list and lands in another (a board
 * card changing column): `out:send={{ key }}` and `in:receive={{ key }}` with the same key, plus
 * `animate:listFlip` for its neighbours. Make one pair per board. Reduced motion: no movement.
 */
export function cardCrossfade() {
	return crossfade({
		duration: (d) => (prefersReducedMotion() ? 0 : Math.min(320, 160 + Math.sqrt(d) * 6)),
		easing: cubicOut,
		fallback: (node) => (prefersReducedMotion() ? { duration: 0 } : fade(node, { duration: 120 }))
	});
}

/** Svelte transition: a short rise and fade, for things that appear in place ({#if}). */
export function rise(
	_node: Element,
	{ delay = 0, duration = 220, y = 8 }: { delay?: number; duration?: number; y?: number } = {}
): TransitionConfig {
	if (prefersReducedMotion()) return { duration: 0 };
	return {
		delay,
		duration,
		easing: cubicOut,
		css: (t) => `opacity: ${t}; transform: translateY(${(1 - t) * y}px)`
	};
}
