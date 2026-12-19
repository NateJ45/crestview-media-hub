import { describe, expect, it } from 'vitest';
import { boardColumns, lastSpan } from './cue-grid.js';

describe('last tile span', () => {
	it('spans the leftover columns', () => {
		expect(lastSpan(3, 2)).toBe(2);
		expect(lastSpan(5, 4)).toBe(4);
		expect(lastSpan(4, 4)).toBe(1);
		expect(lastSpan(7, 3)).toBe(3);
		expect(lastSpan(3, 1)).toBe(1);
	});
});

describe('board columns', () => {
	it('is ceil(stations / 2), at least one', () => {
		expect([0, 1, 2, 3, 4, 5, 6].map(boardColumns)).toEqual([1, 1, 1, 2, 2, 3, 3]);
	});
	it('keeps every board two rows of the same tiles', () => {
		for (const n of [2, 3, 4, 5, 6]) expect(Math.ceil(n / boardColumns(n))).toBe(2);
	});
});
