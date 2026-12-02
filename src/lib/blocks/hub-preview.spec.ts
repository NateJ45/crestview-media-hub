import { describe, expect, it } from 'vitest';
import {
	cardScreens,
	screenAt,
	screenProgress,
	scrollTargetFor,
	trackProgress
} from './hub-preview';

describe('hub glimpse stage maths', () => {
	it('maps the track position to progress, clamped', () => {
		// track 2300 tall, stage 800, sticks at 76: scrollable 1500
		expect(trackProgress(200, 76, 2300, 800)).toBe(0);
		expect(trackProgress(76, 76, 2300, 800)).toBe(0);
		expect(trackProgress(76 - 750, 76, 2300, 800)).toBeCloseTo(0.5);
		expect(trackProgress(-5000, 76, 2300, 800)).toBe(1);
		expect(trackProgress(0, 76, 500, 800)).toBe(0);
	});

	it('picks one of n screens and never runs past the last', () => {
		expect(screenAt(0, 4)).toBe(0);
		expect(screenAt(0.24, 4)).toBe(0);
		expect(screenAt(0.25, 4)).toBe(1);
		expect(screenAt(0.99, 4)).toBe(3);
		expect(screenAt(1, 4)).toBe(3);
		expect(screenAt(-1, 4)).toBe(0);
		expect(screenAt(0.5, 0)).toBe(0);
	});

	it('fills the active line from 0 to 1 within its own screen', () => {
		expect(screenProgress(0, 4)).toBe(0);
		expect(screenProgress(0.125, 4)).toBeCloseTo(0.5);
		expect(screenProgress(0.25, 4)).toBeCloseTo(0);
		expect(screenProgress(1, 4)).toBe(1);
	});

	it('scrolls to a point that lands in the asked screen', () => {
		const top = 3000;
		const scrollable = 1500;
		for (let i = 0; i < 4; i++) {
			const y = scrollTargetFor(i, 4, top, 76, scrollable);
			const p = trackProgress(top - y, 76, scrollable + 800, 800);
			expect(screenAt(p, 4)).toBe(i);
		}
	});
});

describe('cardScreens', () => {
	const all = ['path', 'lesson', 'badges', 'thisSunday'].map((screen) => ({ screen }));
	it('gives watch the lesson, shadow the path and run it This Sunday', () => {
		expect(cardScreens(3, all)).toEqual(['lesson', 'path', 'thisSunday']);
	});
	it('falls back to the listed screen at that place, then to none', () => {
		expect(cardScreens(3, [{ screen: 'badges' }, { screen: 'path' }])).toEqual([
			'badges',
			'path',
			null
		]);
		expect(cardScreens(2, [])).toEqual([null, null]);
	});
});
