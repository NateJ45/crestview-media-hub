// `use:scrollReveal` on the public page frame: each block heading (h2) rises line by line
// (SplitText), then its section fades up 24px, once, when it scrolls into view. Public pages
// only; GSAP is loaded here on demand. Reduced motion: nothing happens (the action does not
// even load GSAP). The hero (h1, its own sequence) and anything marked data-no-reveal are left
// alone.
import { loadMotion } from './gsap.js';

export function scrollReveal(node: HTMLElement) {
	if (typeof matchMedia !== 'function') return {};
	let revert: (() => void) | undefined;
	let gone = false;

	loadMotion()
		.then(({ gsap, ScrollTrigger, SplitText }) => {
			if (gone) return;
			const mm = gsap.matchMedia();
			mm.add('(prefers-reduced-motion: no-preference)', () => {
				const heads = [...node.querySelectorAll<HTMLElement>('h2')].filter(
					// A heading that holds a button (the accordion rows) is a control, not a title.
					(h) => !h.closest('[data-no-reveal]') && !h.querySelector('button, a, input')
				);
				const sections = new Set<Element>();
				for (const h of heads) {
					SplitText.create(h, {
						type: 'lines',
						mask: 'lines',
						autoSplit: true,
						onSplit(self) {
							return gsap.from(self.lines, {
								yPercent: 110,
								duration: 0.8,
								stagger: 0.08,
								ease: 'power3.out',
								scrollTrigger: { trigger: h, start: 'top 90%', once: true }
							});
						}
					});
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
		});

	return {
		destroy() {
			gone = true;
			revert?.();
		}
	};
}
