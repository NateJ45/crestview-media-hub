// Pure maths of the manifesto block: the crest that rises over the photo and the "inking" of
// the sentences, so the component only reads the scroll and writes the numbers. DESIGN.md
// "Public pages and blocks".

export const CREST_POINTS = 121;
/** Opacity of a letter that has not been inked yet (the paragraph's faint state). */
export const FAINT = 0.2;
/** Units of scroll a paragraph spends fading in, and that one letter spends darkening. */
export const FADE_UNITS = 40;
export const LETTER_UNITS = 10;
export const QUANTUM = 0.02;

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** How far the crest has risen: 0 when the pale section's top is at the viewport's bottom, 1 after 72% of a screen. */
export function crestProgress(innerHeight: number, sectionTop: number): number {
	if (innerHeight <= 0) return 0;
	return clamp((innerHeight - sectionTop) / (0.72 * innerHeight));
}

/** The width factor: a small hump at first (12), then 322 (nearly flat); doubled on phones. */
export const crestWidth = (p: number, narrow: boolean): number =>
	(12 + 310 * p ** 4) * (narrow ? 2 : 1);

/** The height of the hump, 0 to 1, easing out as it rises. */
export const crestHeight = (p: number): number => 1 - (1 - p) ** 2.2;

/** One y (percent of the overlay height, 0 = top) of the curve at distance d from the centre. */
export const crestY = (a: number, d: number): number => 100 - (100 * a) / (1 + d * d) ** 1.5;

/** The curve as [x%, y%] pairs, CREST_POINTS of them from the left edge to the right edge. */
export function crestPoints(p: number, narrow: boolean): [number, number][] {
	const a = crestHeight(clamp(p));
	const w = crestWidth(clamp(p), narrow);
	const out: [number, number][] = [];
	for (let i = 0; i < CREST_POINTS; i++) {
		const x = (100 * i) / (CREST_POINTS - 1);
		out.push([x, crestY(a, (x - 50) / w)]);
	}
	return out;
}

const num = (n: number) => String(Math.round(n * 100) / 100);

/** The overlay's clip-path: the curve, then down the right edge and back along the bottom. */
export function crestClip(p: number, narrow: boolean): string {
	const pts = crestPoints(p, narrow).map(([x, y]) => `${num(x)}% ${num(y)}%`);
	return `polygon(${pts.join(',')},100% 100%,0% 100%)`;
}

/** Split a sentence into words, each a list of letters, for the per-letter spans. */
export const splitWords = (text: string): string[][] =>
	text
		.split(/\s+/)
		.filter(Boolean)
		.map((w) => Array.from(w));

/** How many letters inking counts in a sentence (spaces are not letters). */
export const letterCount = (text: string): number => splitWords(text).flat().length;

/** Total scroll units for these sentences: per paragraph 40 to fade in, then letters + 10. */
export const inkTotal = (counts: readonly number[]): number =>
	counts.reduce((sum, n) => sum + FADE_UNITS + n + LETTER_UNITS, 0);

/**
 * Where the scroll is, 0 to 1: 0 when the first paragraph's top reaches 80% of the screen
 * height, 1 when the last paragraph's bottom does. Tops are viewport coordinates.
 */
export function inkProgress(firstTop: number, lastBottom: number, innerHeight: number): number {
	const span = lastBottom - firstTop;
	if (span <= 0) return 1;
	return clamp((0.8 * innerHeight - firstTop) / span);
}

/** Round to the nearest 0.02 so the DOM is only touched when something visibly changes. */
export const quantize = (n: number): number => Math.round(n / QUANTUM) * QUANTUM;

export type InkState = { opacity: number; letters: number[] }[];

/**
 * Every letter's opacity at progress `p` (0 to 1) through `counts` (letters per paragraph).
 * A paragraph first fades from nothing to faint (0.2) over 40 units; then its letters darken
 * from 0.2 to 1 left to right, letter i starting i units in and taking 10 (so they overlap);
 * the next paragraph follows. Paragraph `opacity` is the fade; `letters` hold the final value
 * of each letter (faint until its turn), so the fade is carried by the paragraph alone.
 */
export function inkAt(p: number, counts: readonly number[]): InkState {
	const total = inkTotal(counts);
	const u = clamp(p) * total;
	let start = 0;
	return counts.map((n) => {
		const local = u - start;
		start += FADE_UNITS + n + LETTER_UNITS;
		const fade = clamp(local / FADE_UNITS);
		const t = local - FADE_UNITS;
		const letters = Array.from({ length: n }, (_, i) =>
			quantize(FAINT + (1 - FAINT) * clamp((t - i) / LETTER_UNITS))
		);
		return { opacity: quantize(fade), letters };
	});
}
