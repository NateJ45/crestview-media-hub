import { describe, expect, it } from 'vitest';
import { lengthWords } from './page-video-choices';

describe('lengthWords', () => {
	it('writes minutes and padded seconds', () => {
		expect(lengthWords(42)).toBe('0:42');
		expect(lengthWords(75.4)).toBe('1:15');
		expect(lengthWords(600)).toBe('10:00');
	});
	it('is empty when the length is unknown', () => {
		expect(lengthWords(null)).toBe('');
		expect(lengthWords(0)).toBe('');
		expect(lengthWords(Number.NaN)).toBe('');
	});
});
