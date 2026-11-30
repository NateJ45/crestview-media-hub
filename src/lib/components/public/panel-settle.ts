// The end-of-page panels (the closing form and the inner pages' join band) settle as the visitor
// reaches them: a small scale from 0.96 to 1 and the corners easing out to their full radius,
// both tied to the scroll, never pinned and never snapped. Only transform and clip-path move.
// GSAP comes through loadMotion(), inside gsap.matchMedia(), so reduced motion gets nothing at
// all and the panel is simply drawn in its final shape. Public pages only.
import { loadMotion } from './gsap.js';

export function panelSettle(node: HTMLElement) {
	if (typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches)
		return {};
	let revert: (() => void) | undefined;
	let gone = false;
	loadMotion()
		.then(({ gsap }) => {
			if (gone) return;
			const mm = gsap.matchMedia();
			mm.add('(prefers-reduced-motion: no-preference)', () => {
				// The final corner radius is the panel's own CSS (36px, 24px on phones).
				const r = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 24;
				gsap.fromTo(
					node,
					{ scale: 0.96, clipPath: 'inset(0px round 8px)', transformOrigin: '50% 100%' },
					{
						scale: 1,
						clipPath: `inset(0px round ${r}px)`,
						ease: 'none',
						scrollTrigger: {
							trigger: node.parentElement ?? node,
							start: 'top bottom',
							end: 'top 35%',
							scrub: true
						}
					}
				);
			});
			revert = () => mm.revert();
		})
		.catch(() => {
			/* no GSAP: the panel simply shows */
		});
	return {
		destroy() {
			gone = true;
			revert?.();
		}
	};
}
