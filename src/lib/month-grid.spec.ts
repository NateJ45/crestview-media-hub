import { describe, expect, it } from 'vitest';
import { monthGrid, monthWords, shiftMonth } from './month-grid.js';

describe('a month of days', () => {
	it('draws Sunday first, with blanks before the 1st', () => {
		const grid = monthGrid('2027-01', new Map([['2027-01-10', 'on']]), '2027-01-05');
		expect(grid[0].map((c) => c.day)).toEqual([0, 0, 0, 0, 0, 1, 2]);
		expect(grid.flat().find((c) => c.today)?.day).toBe(5);
		expect(grid.flat().find((c) => c.mark)?.date).toBe('2027-01-10');
		expect(grid.every((r) => r.length === 7)).toBe(true);
	});

	it('moves between months across a year end, and says which one it is', () => {
		expect(shiftMonth('2026-12', 1)).toBe('2027-01');
		expect(shiftMonth('2027-01', -1)).toBe('2026-12');
		expect(monthWords('2027-01')).toBe('January 2027');
	});
});
