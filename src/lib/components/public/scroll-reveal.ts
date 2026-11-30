// `use:scrollReveal` on the public page frame: each block heading (h2 and any display heading)
// rises line by line from behind a mask (SplitText; LINE_RISE is shared with lineReveal), then
// its section fades up 24px, once, when it scrolls into view. Each heading it takes over gets
// data-lr, which also lifts the CSS hold on display headings (app.css). Public pages only; GSAP
// is loaded here on demand. Reduced motion: nothing happens (the action does not even load
// GSAP). The hero (h1, its own sequence), headings that lineReveal owns (data-lr) and anything
// marked data-no-reveal are left alone.
import { loadMotion } from './gsap.js';

/** One line rise for every display heading: about 600ms, 50ms between lines. */
export const LINE_RISE = { yPercent: 110, duration: 0.6, stagger: 0.05, ease: 'power3.out' };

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
						type: 'lines',
						mask: 'lines',
						autoSplit: true,
						onSplit(self) {
							return gsap.from(self.lines, {
								...LINE_RISE,
								scrollTrigger: { trigger: h, start: 'top 90%', once: true }
							});
						}
					});
					h.setAttribute('data-lr', 'done');
					const sec = h.closest('section, article');
					if (sec && node.contains(sec) && !sections.has(sec)) {
						sections.add(sec);
						gsap.from(sec, {
							opacity: 0,
							y: 24,
							duration: 0.7,
							delay: 0.12,
							ease: 'power2.out',
							clearProps: 'opacity,transform',
							scrollTrigger: { trigger: sec, start: 'top 92%', once: true }
						});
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
