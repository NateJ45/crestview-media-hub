import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { desks } from './desk-tour';

describe('desk tour', () => {
	it('has the three desks', () => {
		expect(desks.map((d) => d.key)).toEqual(['pp', 'x32', 'atem']);
	});
	for (const d of desks) {
		it(`${d.key}: one key spot, numbered in order, inside the drawing`, () => {
			expect(d.spots.filter((s) => s.key)).toHaveLength(1);
			expect(d.spots.map((s) => s.n)).toEqual(d.spots.map((_, i) => i + 1));
			for (const s of d.spots) {
				expect(s.x).toBeGreaterThan(0);
				expect(s.x).toBeLessThan(100);
				expect(s.y).toBeGreaterThan(0);
				expect(s.y).toBeLessThan(100);
				for (const v of s.at ?? []) {
					expect(v).toBeGreaterThan(0);
					expect(v).toBeLessThan(100);
				}
			}
		});
		it(`${d.key}: plain words, no em-dashes, nothing team-only`, () => {
			const all = [d.name, d.what, ...d.spots.flatMap((s) => [s.title, s.text])].join(' ');
			expect(all).not.toMatch(/—/);
			expect(all).not.toMatch(/password|login|@|0930/i);
		});
		it.skipIf(!d.photo)(`${d.key}: its photo is credited, freely licensed and on disk`, () => {
			const p = d.photo!;
			expect(p.author.length).toBeGreaterThan(0);
			expect(p.licence).toMatch(/^(CC0|CC BY(-SA)? \d\.\d)$/);
			expect(p.source).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
			expect(p.alt.length).toBeGreaterThan(20);
			for (const w of [800, 1600]) expect(existsSync(`static/desk/${p.name}-${w}.webp`)).toBe(true);
		});
	}
});
