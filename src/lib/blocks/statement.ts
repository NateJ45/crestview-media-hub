// Pure maths of the statement block ("why it matters"): which words are lit at a scroll
// position, so the component only reads rects and writes a number per word. DESIGN.md
// "Statement block (why it matters)".
import type { InlineNode } from './inline.js';

/** A word turns ink as its top crosses this share of the viewport height. */
export const LIT_LINE = 0.65;
/** Strong phrases turn ink earlier: when they cross this share. */
export const STRONG_LINE = 0.85;
/** Viewport heights a word spends turning from grey to ink. */
export const RAMP = 0.06;
/** Extra viewport heights between the first and last word of a line (left to right). */
export const STAGGER = 0.1;
/** Lit amounts are rounded to this step so a style is only written when it visibly changes. */
export const STEP = 0.25;

export const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

/** Round to the nearest STEP (0, 0.25, 0.5, 0.75, 1). */
export const quantize = (n: number, step = STEP): number => Math.round(n / step) * step;

export type LitInput = {
	/** The word's top edge in viewport pixels. */
	top: number;
	/** Viewport height in pixels. */
	height: number;
	/** The word's place in its line, 0-based, and the line's word count. */
	index: number;
	count: number;
	strong?: boolean;
};

/** How lit a word is, 0 (grey) to 1 (ink), quantised. Reads only the position, so it reverses on scroll up. */
export function litLevel({ top, height, index, count, strong = false }: LitInput): number {
	if (height <= 0) return 1;
	const line = (strong ? STRONG_LINE : LIT_LINE) * height;
	const delay = strong || count < 2 ? 0 : STAGGER * height * (index / (count - 1));
	return quantize(clamp((line - top - delay) / (RAMP * height)));
}

/** The percent of ink in the mix (0 to 100) for a lit amount. */
export const inkPercent = (level: number): number => Math.round(clamp(level) * 100);

/** One styled run of a word. */
export type Seg = { text: string; strong: boolean; em: boolean };
export type Word = { segs: Seg[]; strong: boolean };
export type LineWords = { words: Word[]; hasLink: boolean; plain: string };

/**
 * Cut parsed inline nodes into words (pieces touching each other stay one word, so
 * "**big**," is one word). A line holding a link is marked, because the component draws
 * such a line whole so the link stays a real, focusable link.
 */
export function lineWords(nodes: InlineNode[]): LineWords {
	const words: Word[] = [];
	let cur: Seg[] = [];
	let hasLink = false;
	const flush = () => {
		if (cur.length) words.push({ segs: cur, strong: cur.some((s) => s.strong) });
		cur = [];
	};
	const walk = (list: InlineNode[], strong: boolean, em: boolean) => {
		for (const n of list) {
			if (n.kind === 'text') {
				for (const piece of n.text.split(/(\s+)/)) {
					if (!piece) continue;
					if (/^\s+$/.test(piece)) flush();
					else cur.push({ text: piece, strong, em });
				}
			} else if (n.kind === 'link') {
				hasLink = true;
				walk(n.children, strong, em);
			} else walk(n.children, strong || n.kind === 'strong', em || n.kind === 'em');
		}
	};
	walk(nodes, false, false);
	flush();
	return { words, hasLink, plain: words.map((w) => w.segs.map((s) => s.text).join('')).join(' ') };
}

// ---- The staged version (photos present): a sticky stage inside a tall track ----
// Progress runs 0 to 1 over the track's scroll (track height minus one viewport). One sentence is
// shown at a time; the closing line follows; then the next section's colour climbs the stage in
// steps, behind the closing line. Beats are measured in "slots": one slot is one sentence's scroll.

/** Viewports of scroll one sentence gets. */
export const SLOT_VH = 0.6;
/** Viewports of scroll the closing line and the column hand-off share. */
export const TAIL_VH = 0.5;
/** The same tail in slots. */
export const TAIL_SLOTS = TAIL_VH / SLOT_VH;
/** The closing line takes over this many slots before the last sentence's slot ends. */
export const CLOSING_LEAD = 0.35;
/** Slots a sentence takes to light, word by word (fully lit by the middle of its share). */
export const SENTENCE_RAMP = 0.5;
/** The columns start rising this many slots past the last sentence, and finish with the scroll. */
export const HAND_START = 0.25;
export const HAND_LEN = TAIL_SLOTS - HAND_START;
/** Share of the hand-off by which the columns' starts are spread (left to right). */
export const COLUMN_SPREAD = 0.5;

/** Viewports of scroll the stage is held for, with `n` sentences. */
export const scrollVh = (n: number): number => Math.max(1, n) * SLOT_VH + TAIL_VH;
/** The track's height in viewports (one more than the scroll it gives the stage): 0.6 n + 1.5. */
export const trackVh = (n: number): number => scrollVh(n) + 1;

/** Scroll position in slots at a progress (a sentence is one slot). */
export const stageUnits = (progress: number, n: number): number =>
	(clamp(progress) * scrollVh(n)) / SLOT_VH;

/** Progress through a track from its rect: 0 when its top meets the viewport top, 1 when its bottom meets the viewport bottom. */
export function trackProgress(top: number, height: number, viewport: number): number {
	const run = height - viewport;
	return run <= 0 ? 1 : clamp(-top / run);
}

/** Which beat is on screen: 0 to n-1 are the sentences, n is the closing line. */
export function stageBeat(progress: number, n: number): number {
	if (n <= 0) return 0;
	const u = stageUnits(progress, n);
	if (u >= n - CLOSING_LEAD) return n;
	return Math.min(n - 1, Math.floor(u));
}

/** How lit word `index` of `count` is (0 to 1, quantised) in sentence `i`, which lights over SENTENCE_RAMP. */
export function sentenceLevel(
	progress: number,
	n: number,
	i: number,
	index: number,
	count: number
): number {
	const q = clamp((stageUnits(progress, n) - i) / SENTENCE_RAMP);
	const start = count > 1 ? 0.6 * (index / (count - 1)) : 0;
	return quantize(clamp((q - start) / 0.4));
}

/** The hand-off's progress: 0 until the closing line has been read, 1 when the columns cover the stage. */
export function handoff(progress: number, n: number): number {
	const t = (stageUnits(progress, n) - (Math.max(1, n) + HAND_START)) / HAND_LEN;
	// Rounded so the columns cover the stage exactly at the end of the track.
	return clamp(Math.round(t * 1e6) / 1e6);
}

/** How far column `col` of `cols` has risen (0 hidden below, 1 covering), stepped left to right with an ease-out. */
export function columnRise(t: number, col: number, cols: number, spread = COLUMN_SPREAD): number {
	const start = cols > 1 ? (spread * col) / (cols - 1) : 0;
	const local = clamp((t - start) / (1 - (cols > 1 ? spread : 0)));
	return 1 - (1 - local) ** 3;
}

/**
 * The hand-off as one shape: a CSS polygon of the columns' tops, left to right, closed along the
 * foot. At 0 it is flat on the floor (nothing shows); at 1 it is the whole stage. One shape, so
 * there is no seam between two columns and the words inside it are cut at the same edge.
 */
export function stairs(t: number, cols: number): string {
	const pct = (n: number) => `${Math.round(n * 1e4) / 100}%`;
	const tops = Array.from({ length: cols }, (_, c) => pct(1 - columnRise(t, c, cols)));
	const steps = tops.flatMap((y, c) => [`${pct(c / cols)} ${y}`, `${pct((c + 1) / cols)} ${y}`]);
	return `polygon(0% 100%, ${steps.join(', ')}, 100% 100%)`;
}
