import { describe, expect, it } from 'vitest';
import { revealFrom, stripShift, swipeStep, wrapIndex } from './job-carousel';

describe('jobs carousel maths', () => {
	it('wraps the index both ways', () => {
		expect(wrapIndex(-1, 6)).toBe(5);
		expect(wrapIndex(6, 6)).toBe(0);
		expect(wrapIndex(3, 6)).toBe(3);
		expect(wrapIndex(2, 0)).toBe(0);
		expect(wrapIndex(Number.NaN, 6)).toBe(0);
	});
	it('centres the chosen name in the window', () => {
		const lefts = [0, 200, 420];
		const widths = [160, 180, 120];
		expect(stripShift(lefts, widths, 0, 1000)).toBe(420);
		expect(stripShift(lefts, widths, 1, 1000)).toBe(210);
		expect(stripShift(lefts, widths, 9, 1000)).toBe(20);
		expect(stripShift([], [], 0, 1000)).toBe(0);
		expect(stripShift(lefts, widths, 0, 0)).toBe(0);
	});
	it('counts only a clear sideways swipe', () => {
		expect(swipeStep(-80, 4)).toBe(1);
		expect(swipeStep(80, 4)).toBe(-1);
		expect(swipeStep(30, 0)).toBe(0);
		expect(swipeStep(-80, 90)).toBe(0);
	});
	it('wipes in from the side moved to', () => {
		expect(revealFrom(1)).toContain('0% 0% 0% 100%');
		expect(revealFrom(-1)).toContain('0% 100% 0% 0%');
	});
});
