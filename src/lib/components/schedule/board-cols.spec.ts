import { describe, expect, it } from 'vitest';
import { boardColumns } from './board-cols.js';

describe('boardColumns', () => {
	it('draws four columns before the width is known', () => {
		expect(boardColumns(0)).toBe(4);
		expect(boardColumns(Number.NaN)).toBe(4);
	});
	it('is one Sunday below 720px', () => {
		expect(boardColumns(299)).toBe(1);
		expect(boardColumns(320)).toBe(1);
		expect(boardColumns(640)).toBe(1);
	});
	it('fits as many 300px columns as the width allows', () => {
		expect(boardColumns(720)).toBe(2);
		expect(boardColumns(1280)).toBe(4);
		expect(boardColumns(1920)).toBe(6);
	});
});
