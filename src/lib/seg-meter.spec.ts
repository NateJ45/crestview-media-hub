import { describe, expect, it } from 'vitest';
import { MAX_SEGMENTS, segments } from './seg-meter';

describe('segments', () => {
	it('lights one segment per done step, in order', () => {
		expect(segments(2, 5)).toEqual([true, true, false, false, false]);
		expect(segments(0, 3)).toEqual([false, false, false]);
		expect(segments(3, 3)).toEqual([true, true, true]);
	});

	it('clamps out-of-range values', () => {
		expect(segments(9, 3)).toEqual([true, true, true]);
		expect(segments(-1, 2)).toEqual([false, false]);
	});

	it('draws no segments for nothing or for too many steps', () => {
		expect(segments(0, 0)).toEqual([]);
		expect(segments(5, MAX_SEGMENTS + 1)).toEqual([]);
		expect(segments(5, MAX_SEGMENTS)).toHaveLength(MAX_SEGMENTS);
	});
});
