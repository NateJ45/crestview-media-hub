import { describe, expect, it } from 'vitest';
import { dealPlan, dealSlug, hashSeed, mayDeal, seededRandom, shuffleSeeded } from './deal.js';

describe('seeded deal', () => {
	it('gives the same hand for the same page and a different one for another', () => {
		expect(dealPlan('/jobs', 5)).toEqual(dealPlan('/jobs', 5));
		expect(dealPlan('/jobs', 5)).not.toEqual(dealPlan('/sunday', 5));
		expect(hashSeed('a')).toBe(hashSeed('a'));
		const r = seededRandom(7);
		const v = r();
		expect(v).toBeGreaterThanOrEqual(0);
		expect(v).toBeLessThan(1);
	});
	it('keeps tilts small and bends in range', () => {
		for (const c of dealPlan('/learn', 7)) {
			expect(Math.abs(c.rot)).toBeGreaterThanOrEqual(1);
			expect(Math.abs(c.rot)).toBeLessThanOrEqual(7);
			expect(c.bend).toBeGreaterThanOrEqual(3);
			expect(c.bend).toBeLessThanOrEqual(8);
		}
	});
	it('shuffles without losing or changing the input', () => {
		const src = ['a', 'b', 'c', 'd'];
		const out = shuffleSeeded(src, '/watch');
		expect([...out].sort()).toEqual(src);
		expect(src).toEqual(['a', 'b', 'c', 'd']);
		expect(shuffleSeeded(src, '/watch')).toEqual(out);
	});
});

describe('dealSlug and mayDeal', () => {
	const base = {
		reducedMotion: false,
		saveData: false,
		slug: '/jobs',
		history: false,
		alreadyPlayed: false,
		scrollY: 0,
		preview: false
	};
	it('reads previews and slashes as the real page', () => {
		expect(dealSlug('/preview/jobs/')).toBe('/jobs');
		expect(dealSlug('/preview')).toBe('/');
	});
	it('plays on a fresh inner page', () => {
		expect(mayDeal(base)).toBe(true);
	});
	it.each([
		['reduced motion', { reducedMotion: true }],
		['save data', { saveData: true }],
		['back or forward', { history: true }],
		['already played', { alreadyPlayed: true }],
		['preview', { preview: true }],
		['the form page', { slug: '/try' }],
		['home', { slug: '/' }],
		['scrolled', { scrollY: 400 }]
	])('stays off for %s', (_, patch) => {
		expect(mayDeal({ ...base, ...patch })).toBe(false);
	});
});
