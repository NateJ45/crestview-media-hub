// GSAP is the motion engine of the PUBLIC pages only (DESIGN.md "Motion"). It is loaded with a
// dynamic import() from a component's onMount or an action, never at the top of a module, so
// the server render and the signed-in areas never download it. Plugins are registered here,
// once, in the browser. Always make animations inside gsap.context() / gsap.matchMedia() and
// revert them on destroy.
import type { gsap as Gsap } from 'gsap';
import type { ScrollTrigger as ScrollTriggerType } from 'gsap/ScrollTrigger';
import type { SplitText as SplitTextType } from 'gsap/SplitText';

export type Motion = {
	gsap: typeof Gsap;
	ScrollTrigger: typeof ScrollTriggerType;
	SplitText: typeof SplitTextType;
};

let loaded: Promise<Motion> | undefined;

export function loadMotion(): Promise<Motion> {
	loaded ??= Promise.all([import('gsap'), import('gsap/ScrollTrigger'), import('gsap/SplitText')])
		.then(([g, st, sp]) => {
			const gsap = g.gsap ?? g.default;
			gsap.registerPlugin(st.ScrollTrigger, sp.SplitText);
			return { gsap, ScrollTrigger: st.ScrollTrigger, SplitText: sp.SplitText };
		})
		.catch((e) => {
			loaded = undefined;
			throw e;
		});
	return loaded;
}
