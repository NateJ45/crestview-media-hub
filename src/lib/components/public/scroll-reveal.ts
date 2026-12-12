// `use:scrollReveal` on the public page frame: each block heading (h2 and any display heading)
// rises line by line from behind a mask (SplitText; LINE_RISE is shared with lineReveal), then
// its section fades up 24px, once, when it scrolls into view. Each heading it takes over gets
// data-lr, which also lifts the CSS hold on display headings (app.css). Public pages only; GSAP
// is loaded here on demand. Reduced motion: nothing happens (the action does not even load
// GSAP). The hero (h1, its own sequence), headings that lineReveal owns (data-lr) and anything
// marked data-no-reveal are left alone.
import { loadMotion } from './gsap.js';
import { settleInView } from './motion-safety.js';

/**
 * One line rise for every display heading: about 600ms, 50ms between lines. 125% rather than
 * 110% because each line's mask now reaches below the baseline (.lrline-mask in app.css), so a
 * line travels a little further before it is fully hidden.
 */
export const LINE_RISE = { yPercent: 125, duration: 0.6, stagger: 0.05, ease: 'power3.out' };

/**
 * How every public heading is split for the rise. SplitText names each mask after the line class
 * plus "-mask", so the masks are .lrline-mask: app.css gives them room above and below the line
 * box (descenders: g, y, p) with a matching negative margin, so nothing is clipped while a line
 * rises and the layout does not move. Keep the class one word: SplitText suffixes every word.
 */
export const LINE_SPLIT = { type: 'lines', mask: 'lines', linesClass: 'lrline' } as const;

export function scrollReveal(node: HTMLElement) {
	if (typeof matchMedia !== 'function') return {};
	let revert: (() => void) | undefined;
	let gone = false;

	loadMotion()
		.then(({ gsap, ScrollTrigger, SplitText }) => {
			if (gone) return;
			const mm = gsap.matchMedia();
			mm.add('(prefers-reduced-motion: no-preference)', () => {
				const heads = [
					...node.querySelectorAll<HTMLElement>('h2, .pub-display-1, .pub-display-2')
				].filter(
					// A heading that holds a button (the accordion rows) is a control, not a title;
					// an h1 is the hero's own sequence; data-lr means lineReveal already owns it.
					(h) =>
						h.tagName !== 'H1' &&
						!h.hasAttribute('data-lr') &&
						!h.closest('[data-no-reveal]') &&
						!h.querySelector('button, a, input')
				);
				const sections = new Set<Element>();
				for (const h of heads) {
					SplitText.create(h, {
						...LINE_SPLIT,
						autoSplit: true,
						onSplit(self) {
							return settleInView(
								gsap.from(self.lines, {
									...LINE_RISE,
									scrollTrigger: { trigger: h, start: 'top 90%', once: true }
								}),
								h
							);
						}
					});
					h.setAttribute('data-lr', 'done');
					const sec = h.closest('section, article');
					if (sec && node.contains(sec) && !sections.has(sec)) {
						sections.add(sec);
						settleInView(
							gsap.from(sec, {
								opacity: 0,
								y: 24,
								duration: 0.7,
								delay: 0.12,
								ease: 'power2.out',
								clearProps: 'opacity,transform',
								scrollTrigger: { trigger: sec, start: 'top 92%', once: true }
							}),
							sec
						);
					}
				}
				ScrollTrigger.refresh();
			});
			revert = () => mm.revert();
		})
		.catch(() => {
			/* no GSAP: the page simply shows */
		})
		.finally(() => {
			// Whatever happened (reduced motion, no GSAP), nothing stays held.
			if (gone) return;
			for (const h of node.querySelectorAll<HTMLElement>('h2.pub-display-2:not([data-lr])'))
				h.setAttribute('data-lr', 'done');
		});

	return {
		destroy() {
			gone = true;
			revert?.();
		}
	};
}
