import { describe, expect, it } from 'vitest';
import { newSlug } from './announcements';

describe('newSlug', () => {
	it('is 8 characters, starting with a letter, from the safe alphabet', () => {
		for (let i = 0; i < 200; i++) expect(newSlug()).toMatch(/^[a-hj-km-z][a-hj-km-z2-9]{7}$/);
	});
	it('does not favour early characters (no modulo bias)', () => {
		const counts = new Map<string, number>();
		for (let i = 0; i < 4000; i++) {
			const c = newSlug()[0];
			counts.set(c, (counts.get(c) ?? 0) + 1);
		}
		expect(counts.size).toBe(23);
		for (const n of counts.values()) expect(n).toBeGreaterThan(100);
	});
});
