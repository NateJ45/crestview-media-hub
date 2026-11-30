import { describe, expect, it } from 'vitest';
import { anchorOffset, clampIndex, jobFromHash, jobIndexAt } from './job-story.js';

describe('job story maths', () => {
	it('picks the job from scroll progress', () => {
		expect(jobIndexAt(-50, 600, 6)).toBe(0);
		expect(jobIndexAt(0, 600, 6)).toBe(0);
		expect(jobIndexAt(99, 600, 6)).toBe(0);
		expect(jobIndexAt(100, 600, 6)).toBe(1);
		expect(jobIndexAt(599, 600, 6)).toBe(5);
		expect(jobIndexAt(900, 600, 6)).toBe(5);
	});
	it('is safe with bad input', () => {
		expect(jobIndexAt(10, 0, 6)).toBe(0);
		expect(jobIndexAt(NaN, 600, 6)).toBe(0);
		expect(jobIndexAt(10, 600, 1)).toBe(0);
		expect(clampIndex(9, 6)).toBe(5);
		expect(clampIndex(-3, 6)).toBe(0);
		expect(clampIndex(2, 0)).toBe(0);
	});
	it('anchors land inside their own share', () => {
		for (let i = 0; i < 6; i++) {
			expect(jobIndexAt(anchorOffset(i, 6, 3000), 3000, 6)).toBe(i);
		}
		expect(anchorOffset(0, 6, 600)).toBe(50);
		expect(anchorOffset(5, 6, 600)).toBe(550);
	});
	it('reads job hashes', () => {
		const keys = ['sound', 'camera', 'photo'];
		expect(jobFromHash('#job-camera', keys)).toBe(1);
		expect(jobFromHash('#job-nope', keys)).toBe(-1);
		expect(jobFromHash('#jobs', keys)).toBe(-1);
		expect(jobFromHash('', keys)).toBe(-1);
	});
});
