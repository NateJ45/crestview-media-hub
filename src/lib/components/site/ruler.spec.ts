import { describe, expect, it } from 'vitest';
import {
	RULER_PEAK,
	RULER_TICKS,
	activeTick,
	pickSection,
	scrollProgress,
	tickScales
} from './ruler.js';

describe('scrollProgress', () => {
	it('is the share of the scrollable distance, clamped', () => {
		expect(scrollProgress(0, 2000, 1000)).toBe(0);
		expect(scrollProgress(500, 2000, 1000)).toBe(0.5);
		expect(scrollProgress(1500, 2000, 1000)).toBe(1);
	});
	it('is 0 when the page does not scroll', () => {
		expect(scrollProgress(10, 800, 900)).toBe(0);
	});
});

describe('activeTick', () => {
	it('rounds progress across 33 ticks', () => {
		expect(activeTick(0)).toBe(0);
		expect(activeTick(1)).toBe(32);
		expect(activeTick(0.5)).toBe(16);
		expect(activeTick(2)).toBe(32);
	});
});

describe('tickScales', () => {
	const s = tickScales(10);
	it('peaks at the active tick and tapers away', () => {
		expect(s).toHaveLength(RULER_TICKS);
		expect(s[10]).toBeCloseTo(RULER_PEAK, 5);
		expect(s[9]).toBeLessThan(s[10]);
		expect(s[8]).toBeLessThan(s[9]);
		expect(s[11]).toBeCloseTo(s[9], 5);
		expect(s[0]).toBeGreaterThanOrEqual(1);
	});
});

describe('pickSection', () => {
	const hs = [
		{ text: 'One', top: -300 },
		{ text: 'Two', top: 200 },
		{ text: 'Three', top: 700 }
	];
	it('takes the last heading above 40% of the viewport', () => {
		expect(pickSection(hs, 800, 'Page')).toBe('Two');
	});
	it('falls back to the page title before any heading', () => {
		expect(pickSection([{ text: 'One', top: 600 }], 800, ' Page ')).toBe('Page');
		expect(pickSection([], 800, 'Page')).toBe('Page');
	});
});
