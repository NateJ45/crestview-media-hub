import { describe, expect, it } from 'vitest';
import { backoffMs } from './live.svelte';

describe('backoffMs', () => {
	it('doubles from one second and caps at thirty, with at most 20% jitter', () => {
		expect([0, 1, 2, 3, 4, 5, 9].map((n) => backoffMs(n, () => 0))).toEqual([
			1000, 2000, 4000, 8000, 16000, 30000, 30000
		]);
		expect(backoffMs(0, () => 1)).toBe(1200);
		expect(backoffMs(20, () => 1)).toBe(36000);
	});
});
