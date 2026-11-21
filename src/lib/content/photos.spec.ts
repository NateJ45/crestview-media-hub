import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { photoSrc, photoSrcset, photos } from './photos';

describe('hub photos', () => {
	it('has both web sizes on disk for every photo', () => {
		for (const p of Object.values(photos)) {
			for (const size of [1200, 2400] as const) {
				expect(existsSync(`static${photoSrc(p, size)}`)).toBe(true);
			}
		}
	});

	it('gives every photo real alt text, never a team-at-work claim', () => {
		for (const p of Object.values(photos)) {
			expect(p.alt.length).toBeGreaterThan(15);
			expect(p.alt.toLowerCase()).not.toMatch(/team at work|our (sound|stream|camera) team/);
		}
	});

	it('builds a two-size srcset', () => {
		expect(photoSrcset(photos.hero)).toBe(
			'/photos/1-home-hero-sanctuary-1200.jpg 1200w, /photos/1-home-hero-sanctuary-2400.jpg 2400w'
		);
	});
});
