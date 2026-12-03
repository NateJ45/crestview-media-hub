// Pure maths for the public footer (site/Closing.svelte, after the Details Vault "Footer 1"):
// how far the page above has shrunk as the footer comes up. No DOM.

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
