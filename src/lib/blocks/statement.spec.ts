import { describe, expect, it } from 'vitest';
import { parseInline } from './inline.js';
import { inkPercent, litLevel, lineWords, quantize, clamp, growLevel } from './statement.js';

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

describe('growLevel', () => {
	it('is a card while the picture is below the fold', () => {
		expect(growLevel(1000, 1000)).toBe(0);
		expect(growLevel(960, 1000)).toBe(0);
	});
	it('is fully grown once its top is above the upper middle', () => {
		expect(growLevel(400, 1000)).toBe(1);
		expect(growLevel(-300, 1000)).toBe(1);
	});
	it('grows steadily between and never decreases as it scrolls up', () => {
		let last = -1;
		for (let top = 1000; top >= 300; top -= 20) {
			const g = growLevel(top, 1000);
			expect(g).toBeGreaterThanOrEqual(last);
			last = g;
		}
		expect(growLevel(675, 1000)).toBeCloseTo(0.5, 1);
	});
	it('is grown when there is no viewport to measure', () => {
		expect(growLevel(500, 0)).toBe(1);
	});
});
