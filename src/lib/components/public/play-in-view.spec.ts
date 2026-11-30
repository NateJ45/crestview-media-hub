import { describe, expect, it } from 'vitest';
import { chooseClip, isCalm, MIN_RATIO } from './play-in-view';

const c = (id: string, ratio: number, distanceFromCentre: number) => ({
	id,
	ratio,
	distanceFromCentre
});

describe('chooseClip', () => {
	it('picks the most centred clip that is at least half on screen', () => {
		expect(chooseClip([c('a', 1, 300), c('b', 0.8, 40), c('c', 0.6, 120)])).toBe('b');
	});

	it('ignores clips less than half visible, even when they are centred', () => {
		expect(MIN_RATIO).toBe(0.5);
		expect(chooseClip([c('a', 0.49, 0), c('b', 0.5, 500)])).toBe('b');
	});

	it('breaks a distance tie by visibility, then by order', () => {
		expect(chooseClip([c('a', 0.6, 100), c('b', 0.9, 100)])).toBe('b');
		expect(chooseClip([c('a', 0.9, 100), c('b', 0.9, 100)])).toBe('a');
	});

	it('returns null when nothing is visible enough, or there are no clips', () => {
		expect(chooseClip([c('a', 0.2, 10), c('b', 0, 0)])).toBeNull();
		expect(chooseClip([])).toBeNull();
	});

	it('returns null under reduced motion, whatever is on screen', () => {
		expect(chooseClip([c('a', 1, 0)], { reduced: true })).toBeNull();
		expect(chooseClip([c('a', 1, 0)], { reduced: false })).toBe('a');
	});
});

describe('isCalm', () => {
	it('is calm for reduced motion, Save-Data and 2g, and not otherwise', () => {
		expect(isCalm({ reducedMotion: true })).toBe(true);
		expect(isCalm({ reducedMotion: false, saveData: true })).toBe(true);
		expect(isCalm({ reducedMotion: false, effectiveType: '2g' })).toBe(true);
		expect(isCalm({ reducedMotion: false, saveData: false, effectiveType: '4g' })).toBe(false);
	});
});
