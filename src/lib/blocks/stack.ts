// Pure maths for the stacked step panels (StepsStack.svelte, "Your first Sunday"). Each panel
// sticks under the corners; as the next one slides up over it, the one below tips back, shrinks,
// dims and fades, and is gone by the time the next has landed. No DOM, so it can be tested.

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : Number.isFinite(n) ? n : 0);

/**
 * How far panel i has been retired, 0..1, from where the NEXT panel's top is on screen.
 * `nextTop` is that top in viewport pixels, `stick` where panels stick, `view` the viewport
 * height. 0 while the next is still below the screen, 1 once it has landed at `stick`.
 */
export function retireProgress(nextTop: number, stick: number, view: number): number {
	const run = view - stick;
	if (!(run > 0)) return 0;
	return clamp01((view - nextTop) / run);
}

/** A panel's entrance: 0 while its top is at the foot of the screen, 1 once it is 40% up. */
export function enterProgress(top: number, view: number): number {
	if (!(view > 0)) return 1;
	return clamp01((view - top) / (view * 0.6));
}

export type PanelPose = {
	scale: number;
	/** Upward shift, as a percentage of the panel's height. */
	y: number;
	/** Tip backwards round the panel's foot, degrees. */
	tilt: number;
	opacity: number;
	/** The dimming veil over the panel, 0..1. */
	veil: number;
};

/** The pose for a panel that is entering (`enter`) and being retired (`retire`), both 0..1. */
export function panelPose(enter: number, retire: number, first = false): PanelPose {
	const e = clamp01(enter);
	const r = clamp01(retire);
	const from = first ? 0.86 : 0.92;
	return {
		scale: round((from + (1 - from) * e) * (1 - 0.08 * r)),
		y: round(-12 * r),
		tilt: round(16 * r),
		opacity: round(r < 0.55 ? 1 : 1 - (r - 0.55) / 0.45),
		veil: round(Math.min(1, r * 1.4) * 0.55)
	};
}

const round = (n: number): number => Math.round(n * 1000) / 1000;
