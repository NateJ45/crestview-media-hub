import { describe, expect, it } from 'vitest';
import { megabytes, videoOverWords } from './media-over';

describe('media-over', () => {
	it('says how far over the limit a video is', () => {
		expect(videoOverWords(24_300_000, 20_000_000)).toContain('4.3 MB over the 20 MB limit');
		expect(videoOverWords(24_300_000, 20_000_000, true)).toBe(
			'Too big: 4.3 MB over the 20 MB limit'
		);
	});
	it('never rounds a small overage down to nothing', () => {
		expect(megabytes(1)).toBe('0.1 MB');
		expect(videoOverWords(20_000_001, 20_000_000, true)).toBe(
			'Too big: 0.1 MB over the 20 MB limit'
		);
	});
	it('drops the decimal on whole megabytes', () => {
		expect(megabytes(5_000_000)).toBe('5 MB');
	});
});
