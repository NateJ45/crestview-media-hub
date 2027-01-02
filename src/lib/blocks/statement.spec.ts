import { describe, expect, it } from 'vitest';
import { parseInline } from './inline.js';
import {
	inkPercent,
	litLevel,
	lineWords,
	quantize,
	clamp,
	columnRise,
	handoff,
	stairs,
	scrollVh,
	sentenceLevel,
	stageBeat,
	trackProgress,
	trackVh,
	SLOT_VH
} from './statement.js';

const H = 1000;
const w = (top: number, extra = {}) => litLevel({ top, height: H, index: 0, count: 1, ...extra });

describe('litLevel', () => {
	it('is grey below the line and ink above it', () => {
		expect(w(900)).toBe(0);
		expect(w(650)).toBe(0);
		expect(w(500)).toBe(1);
		expect(w(-300)).toBe(1);
	});
	it('ramps in between and reverses with the position', () => {
		const mid = w(620);
		expect(mid).toBeGreaterThan(0);
		expect(mid).toBeLessThan(1);
		expect(w(900)).toBe(0);
	});
	it('lights words left to right on one row', () => {
		const at = (i: number) => litLevel({ top: 580, height: H, index: i, count: 5 });
		expect(at(0)).toBeGreaterThanOrEqual(at(2));
		expect(at(2)).toBeGreaterThanOrEqual(at(4));
		expect(at(0)).toBe(1);
		expect(at(4)).toBeLessThan(1);
	});
	it('lights strong phrases earlier', () => {
		expect(w(700, { strong: true })).toBe(1);
		expect(w(700)).toBe(0);
	});
	it('only ever returns quantised values and clamps', () => {
		for (let t = -200; t < 1200; t += 7) expect([0, 0.25, 0.5, 0.75, 1]).toContain(w(t));
		expect(w(0, { height: 0 })).toBe(1);
		expect(clamp(5)).toBe(1);
		expect(quantize(0.3)).toBe(0.25);
		expect(inkPercent(0.75)).toBe(75);
		expect(inkPercent(2)).toBe(100);
	});
});

describe('lineWords', () => {
	it('splits words and marks strong ones', () => {
		const r = lineWords(parseInline('Nobody **needs to be a tech person**, really'));
		expect(r.plain).toBe('Nobody needs to be a tech person, really');
		expect(r.words.map((x) => x.strong)).toEqual([
			false,
			true,
			true,
			true,
			true,
			true,
			true,
			false
		]);
		expect(r.hasLink).toBe(false);
	});
	it('keeps touching pieces as one word', () => {
		const r = lineWords(parseInline('**big**, small'));
		expect(r.words).toHaveLength(2);
		expect(r.words[0].segs.map((s) => s.text)).toEqual(['big', ',']);
	});
	it('flags links', () => {
		expect(lineWords(parseInline('See [this](/watch) page')).hasLink).toBe(true);
	});
});

describe('staged statement maths', () => {
	it('sizes the track at 0.6 viewports per sentence plus 1.5', () => {
		for (const n of [1, 2, 3, 4]) {
			expect(scrollVh(n)).toBeCloseTo(0.6 * n + 0.5);
			expect(trackVh(n)).toBeCloseTo(0.6 * n + 1.5);
			expect(trackVh(n)).toBeLessThanOrEqual(3.9);
		}
	});
	it('reads progress from the track rect', () => {
		expect(trackProgress(0, 3000, 1000)).toBe(0);
		expect(trackProgress(-1000, 3000, 1000)).toBe(0.5);
		expect(trackProgress(-5000, 3000, 1000)).toBe(1);
		expect(trackProgress(400, 3000, 1000)).toBe(0);
		expect(trackProgress(0, 900, 1000)).toBe(1);
	});
	it('picks the sentence from progress, then the closing line', () => {
		const n = 4;
		const at = (slots: number) => (slots * SLOT_VH) / scrollVh(n); // progress at a slot
		expect(stageBeat(0, n)).toBe(0);
		expect(stageBeat(at(1.01), n)).toBe(1);
		expect(stageBeat(at(2.5), n)).toBe(2);
		expect(stageBeat(at(3.6), n)).toBe(3);
		expect(stageBeat(at(3.7), n)).toBe(4);
		expect(stageBeat(1, n)).toBe(4);
		expect(stageBeat(-1, n)).toBe(0);
		expect(stageBeat(0.5, 0)).toBe(0);
	});
	it('never skips a sentence while scrolling down', () => {
		let last = 0;
		for (let p = 0; p <= 1; p += 0.01) {
			const b = stageBeat(p, 3);
			expect(b - last).toBeLessThanOrEqual(1);
			expect(b).toBeGreaterThanOrEqual(last);
			last = b;
		}
	});
	it('lights a sentence word by word as its slot is scrolled', () => {
		const n = 3;
		const at = (p: number, idx: number) => sentenceLevel(p, n, 1, idx, 5);
		expect(at(0.2, 0)).toBe(0); // before its slot
		const p = ((1 + 0.2) * SLOT_VH) / scrollVh(n);
		expect(at(p, 0)).toBeGreaterThanOrEqual(at(p, 4));
		expect(at(((1 + 0.5) * SLOT_VH) / scrollVh(n), 4)).toBe(1);
		for (let q = 0; q <= 1; q += 0.03) expect([0, 0.25, 0.5, 0.75, 1]).toContain(at(q, 2));
	});
	it('starts the hand-off after the closing line and finishes at the end', () => {
		expect(handoff(0, 4)).toBe(0);
		expect(handoff((4 * SLOT_VH) / scrollVh(4), 4)).toBe(0);
		expect(handoff(1, 4)).toBe(1);
		expect(handoff(((4 + 0.5) * SLOT_VH) / scrollVh(4), 4)).toBeGreaterThan(0);
		expect(handoff(((4 + 0.5) * SLOT_VH) / scrollVh(4), 4)).toBeLessThan(1);
	});
	it('staggers the columns left to right and covers them all at the end', () => {
		for (const cols of [3, 5]) {
			expect(columnRise(0, 0, cols)).toBe(0);
			for (let c = 0; c < cols; c++) expect(columnRise(1, c, cols)).toBe(1);
			const mid = Array.from({ length: cols }, (_, c) => columnRise(0.5, c, cols));
			for (let c = 1; c < cols; c++) expect(mid[c]).toBeLessThanOrEqual(mid[c - 1]);
			expect(mid[0]).toBeGreaterThan(mid[cols - 1]);
		}
		expect(columnRise(0.5, 0, 1)).toBeGreaterThan(0);
	});
	it('draws the hand-off as one staircase: flat on the floor, then the whole stage', () => {
		const tops = (shape: string) =>
			[...shape.matchAll(/([\d.]+)% ([\d.]+)%/g)].slice(1, -1).map((m) => [+m[1], +m[2]]);
		expect(stairs(0, 5).startsWith('polygon(0% 100%, ')).toBe(true);
		expect(stairs(0, 5).endsWith(', 100% 100%)')).toBe(true);
		for (const cols of [3, 5]) {
			expect(tops(stairs(0, cols)).every(([, y]) => y === 100)).toBe(true);
			expect(tops(stairs(1, cols)).every(([, y]) => y === 0)).toBe(true);
			const mid = tops(stairs(0.5, cols));
			expect(mid).toHaveLength(cols * 2);
			// Each column is flat, starts where the last one ended, and the left is ahead of the right.
			for (let c = 0; c < cols; c++) {
				expect(mid[2 * c][1]).toBe(mid[2 * c + 1][1]);
				if (c) expect(mid[2 * c][0]).toBe(mid[2 * c - 1][0]);
			}
			expect(mid[0][0]).toBe(0);
			expect(mid.at(-1)![0]).toBe(100);
			expect(mid[0][1]).toBeLessThan(mid.at(-1)![1]);
		}
	});
});
