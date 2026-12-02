// Pure maths for the public footer (site/Closing.svelte, after the Details Vault "Footer 1"):
// how far the page above has shrunk as the footer comes up, and the giant line's drift. No DOM.

const clamp = (n: number, lo: number, hi: number): number =>
	Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo;

export type FootPose = {
	/** 0 while the footer is below the screen, 1 once it has come up its own height (at most 90% of a screen). */
	p: number;
	/** The page above, scaled from its foot so its sides reach the gutters. */
	scale: number;
	/** The page above's bottom corners, px. */
	radius: number;
	/** How far a band still sits above its place, as a share of the footer's height (times its depth): -1 to 0. */
	lift: number;
};

export function footPose(
	top: number,
	height: number,
	view: number,
	width: number,
	gutter: number
): FootPose {
	const range = Math.min(height, view * 0.9);
	const p = range > 0 ? clamp((view - top) / range, 0, 1) : 0;
	const target = width > 2 * gutter ? (width - 2 * gutter) / width : 1;
	const r = (n: number, d = 1000) => Math.round(n * d) / d;
	return {
		p: r(p),
		scale: r(1 - (1 - target) * p, 10000),
		radius: r(32 * p, 10),
		lift: r(-(1 - p)) || 0
	};
}

export type Drift = {
	x: number;
	push: number;
	pace: number;
	/** 1 normally, 0.15 while a mouse is over the line. */
	calm: number;
	/** Page scroll speed, px per second (down is positive). */
	velocity: number;
	/** One copy of the phrase, px: the loop length. */
	width: number;
	/** Time since the last step, ms. */
	dt: number;
};

/**
 * One step of the giant line: it moves left by one copy every 20 seconds, eased towards an
 * extra push of 0.4 times the scroll speed (scrolling up runs it backwards) and towards the
 * calm pace while a mouse is over it, wrapping inside one copy's width.
 */
export function marqueeStep(d: Drift): { x: number; push: number; pace: number } {
	if (!(d.width > 0)) return { x: 0, push: d.push, pace: d.pace };
	const seconds = clamp(d.dt, 0, 100) / 1000;
	const ease = 1 - Math.exp(-seconds * 5);
	const push = d.push + (clamp(d.velocity, -3000, 3000) * 0.4 - d.push) * ease;
	const pace = d.pace + (d.calm - d.pace) * ease;
	const moved = d.x - ((d.width / 20) * pace + push) * seconds;
	const x = (((((moved % d.width) - d.width) % d.width) + d.width) % d.width) - d.width;
	return { x, push, pace };
}
