import { describe, expect, it } from 'vitest';
import { fitWithin } from './downsize';

describe('fitWithin', () => {
	it('keeps the shape of a wide picture', () => {
		expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
	});
	it('never enlarges', () => {
		expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
	});
	it('keeps at least one pixel of height', () => {
		expect(fitWithin(100000, 1)).toEqual({ width: 1600, height: 1 });
	});
});
