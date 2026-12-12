// Svelte actions for the inner public pages (DESIGN.md "Public pages and blocks"). GSAP comes
// only through loadMotion(), inside gsap.matchMedia() so reduced motion gets nothing at all
// (the actions do not even load GSAP) and everything is reverted on destroy. Public pages only.
import { loadMotion, type Motion } from './gsap.js';
import { settleInView } from './motion-safety.js';
import { LINE_RISE, LINE_SPLIT } from './scroll-reveal.js';

const calm = () =>
	typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `setup` inside a no-preference matchMedia and hands back an action result. */
function withMotion(setup: (m: Motion) => void) {
	if (calm()) return {};
	let revert: (() => void) | undefined;
	let gone = false;
	loadMotion()
		.then((m) => {
			if (gone) return;
			const mm = m.gsap.matchMedia();
			mm.add('(prefers-reduced-motion: no-preference)', () => {
				setup(m);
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

/** A heading that rises line by line from behind a mask when it scrolls into view. */
export function lineReveal(node: HTMLElement, opts: { delay?: number; skip?: boolean } = {}) {
	if (opts.skip) return {};
	node.setAttribute('data-lr', 'own');
	return withMotion(({ gsap, SplitText }) => {
		SplitText.create(node, {
			...LINE_SPLIT,
			autoSplit: true,
			onSplit(self) {
				return settleInView(
					gsap.from(self.lines, {
						...LINE_RISE,
						delay: opts.delay ?? 0,
						scrollTrigger: { trigger: node, start: 'top 92%', once: true }
					}),
					node
				);
			}
		});
	});
}

/**
 * A picture that opens from the bottom (clip-path inset) when it scrolls in, then drifts
 * against the scroll (yPercent -8 to 8 under a 1.18 scale, so the frame stays full). Put it on
 * the frame (overflow hidden) that holds the img or the drawn panel.
 */
export function clipReveal(
	node: HTMLElement,
	opts: { delay?: number; parallax?: boolean; skip?: boolean; clip?: boolean } = {}
) {
	if (opts.skip) return {};
	return withMotion(({ gsap }) => {
		if (opts.clip !== false)
			settleInView(
				gsap.from(node, {
					clipPath: 'inset(100% 0% 0% 0%)',
					duration: 1.1,
					delay: opts.delay ?? 0,
					ease: 'power3.inOut',
					clearProps: 'clipPath',
					scrollTrigger: { trigger: node, start: 'top 90%', once: true }
				}),
				node
			);
		const media = node.querySelector('img, .ph');
		if (media && opts.parallax !== false) {
			gsap.fromTo(
				media,
				{ yPercent: -8, scale: 1.18 },
				{
					yPercent: 8,
					scale: 1.18,
					ease: 'none',
					scrollTrigger: { trigger: node, start: 'top bottom', end: 'bottom top', scrub: true }
				}
			);
		}
	});
}

/**
 * The week timeline: `.fill` (inside the list) grows with the scroll, each `.step` rises in
 * and takes `data-done` once the line has passed it.
 */
export function timelineMotion(node: HTMLElement) {
	return withMotion(({ gsap, ScrollTrigger }) => {
		const fill = node.querySelector<HTMLElement>('.fill');
		if (fill) {
			gsap.fromTo(
				fill,
				{ scaleY: 0 },
				{
					scaleY: 1,
					ease: 'none',
					scrollTrigger: { trigger: node, start: 'top 55%', end: 'bottom 55%', scrub: 0.4 }
				}
			);
		}
		for (const step of node.querySelectorAll<HTMLElement>('.step')) {
			settleInView(
				gsap.from(step, {
					y: 48,
					opacity: 0,
					duration: 0.8,
					ease: 'power3.out',
					clearProps: 'opacity,transform',
					scrollTrigger: { trigger: step, start: 'top 90%', once: true }
				}),
				step
			);
			ScrollTrigger.create({
				trigger: step,
				start: 'top 55%',
				onToggle: (self) => {
					if (self.isActive || self.progress === 1) step.setAttribute('data-done', '');
					else step.removeAttribute('data-done');
				}
			});
		}
	});
}
