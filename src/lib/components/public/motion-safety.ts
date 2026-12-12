// The entrance may only add to something readable (PUBLIC-LIFT-PLAN step 8, part 1).
// A `gsap.from()` hides its target the moment it is made (the h1's lines sit 125% down, a
// section sits at opacity 0) and only a ScrollTrigger brings it back. ScrollTrigger runs on
// animation frames, and a tab that is in the background, a throttled phone or a slow main
// thread can hold those back for a long time, so the words stayed hidden (seen 2026-12-11 on
// /watch and /learn: h1 at translateY(140px), the stage at opacity 0, six seconds after load).
// `settleInView` is the watchdog: a timer (which does run in the background) finishes any
// entrance whose element is on screen and still unfinished. Anything below the fold keeps its
// entrance for when it scrolls in.

/** What the watchdog needs of a GSAP tween. */
export type Settleable = {
	progress(): number;
	progress(value: number): unknown;
	paused(value: boolean): unknown;
	scrollTrigger?: { kill(revert?: boolean, allowAnimation?: boolean): void } | null;
};

/** When the watchdog looks, in ms after the entrance is set up. */
export const SETTLE_AT = [2000, 5000];

/** True when any part of the element is inside the window. */
export function onScreen(el: Element, view = { height: innerHeight }): boolean {
	const r = el.getBoundingClientRect();
	return r.bottom > 0 && r.top < view.height;
}

/** Finish `tween` (and let go of its trigger) if `el` is on screen and it has not run. */
export function settleNow(tween: Settleable, el: Element, visible = onScreen): boolean {
	if (tween.progress() >= 1 || !visible(el)) return false;
	// kill(revert = false, allowAnimation = true): a ScrollTrigger's kill() takes its animation with
	// it unless told to keep it, and a killed tween can no longer be finished.
	tween.scrollTrigger?.kill(false, true);
	tween.paused(false);
	tween.progress(1);
	return true;
}

/** Watch an entrance: see to it that nothing on screen stays hidden. */
export function settleInView<T extends Settleable>(tween: T, el: Element): T {
	if (typeof setTimeout !== 'function') return tween;
	for (const ms of SETTLE_AT) setTimeout(() => settleNow(tween, el), ms);
	return tween;
}
