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
