// Pure helpers for the reel hero (parts/HeroReel.svelte): where the giant knockout words go,
// how many lines they take, how each line is scaled, and what the scroll shows. No DOM here,
// so they are unit tested (reel-fit.spec.ts).

/** Cap height of Figtree as a share of the font size (uppercase letters only are drawn). */
export const CAP = 0.7;
/** Average uppercase advance of Figtree 800, used before the real text has been measured. */
export const GUESS_EM = 0.68;

/**
 * Lines for the knockout words in a box of this shape (width over height). Two or three words
 * go one per line, or on two lines in a very wide box; longer text is balanced.
 */
export function knockoutLineCount(text: string, aspect: number): number {
	const words = text.trim().split(/\s+/).filter(Boolean);
	if (words.length <= 1) return 1;
	if (words.length <= 3) return aspect >= 2.2 ? 2 : words.length;
	const tall = aspect < 1.4;
	const letters = words.join('').length;
	const n = Math.ceil(letters / (tall ? 8 : 11));
	return Math.max(2, Math.min(tall ? 4 : 3, n, words.length));
}

/** A rough width of a line at font-size 100, for the server render and the first paint. */
export function guessWidth(line: string): number {
	return Math.max(1, line.length) * GUESS_EM * 100;
}

export type Box = { x: number; y: number; width: number; height: number };

/**
 * Where the knockout words sit on a stage of W by H, so they never cover the real words,
 * which are on screen from the first frame. `body` is the block of real words (stage
 * coordinates). Normally the letters take the room between the corner controls and that
 * block; on a short landscape screen they sit to the right of it.
 */
export function knockoutBox(W: number, H: number, body: { top: number; right: number }): Box {
	const side = W * 0.03;
	// Below 1024px the Skip and Pause controls are top right, under the corner controls.
	const top = W < 1024 ? 128 : 84;
	if (W > H && H < 500) {
		const x = body.right + 16;
		return {
			x,
			y: top,
			width: Math.max(80, W - x - side),
			height: Math.max(40, H - 90 - top)
		};
	}
	return {
		x: side,
		y: top,
		width: W - side * 2,
		height: Math.max(40, body.top - 16 - top)
	};
}

export type FittedLine = { size: number; baseline: number; scaleY: number };

/**
 * Scale each line on its own to the box's width (`widths` are natural widths at font-size
 * 100), stack them with a tight gap, and scale all lines down together when the stack is
 * taller than the box. A shorter stack is stretched vertically by one factor (up to
 * `maxScale`) and centred.
 */
export function fitLines(
	widths: number[],
	box: Box,
	{ gap = 0.04, maxScale = 1 }: { gap?: number; maxScale?: number } = {}
): FittedLine[] {
	if (!widths.length) return [];
	let sizes = widths.map((w) => (100 * box.width) / Math.max(1, w));
	const gaps = gap * box.height * (widths.length - 1);
	const caps = sizes.reduce((a, s) => a + s * CAP, 0);
	if (caps + gaps > box.height) {
		const k = Math.max(0, box.height - gaps) / caps;
		sizes = sizes.map((s) => s * k);
	}
	const capSum = sizes.reduce((a, s) => a + s * CAP, 0);
	const scaleY = Math.max(1, Math.min(maxScale, (box.height - gaps) / Math.max(1, capSum)));
	let top = box.y + (box.height - capSum * scaleY - gaps) / 2;
	return sizes.map((size) => {
		const baseline = top + size * CAP * scaleY;
		top = baseline + gap * box.height;
		return { size, baseline, scaleY };
	});
}

/**
 * The first sentence of the lede, and the rest. Small screens show the first sentence only
 * (the rest stays there for screen readers).
 */
export function splitLede(lede: string): [string, string] {
	const text = lede.trim();
	const m = /^(.+?[.!?])\s+(\S.*)$/s.exec(text);
	return m ? [m[1], m[2]] : [text, ''];
}

/** Progress (0 to 1) over the one screen of runway: when the zoom is done and the navy goes. */
export const ZOOM = { fadeFrom: 0.45, end: 0.8 };

/** What the scroll shows at progress `p`: the Scroll pill is only there at the top. */
export function cueAt(p: number): boolean {
	return p <= 0.03;
}
