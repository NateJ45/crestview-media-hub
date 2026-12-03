import { describe, expect, it } from 'vitest';
import { shouldFade, type FadeCandidate } from './image-fade.js';

const base: FadeCandidate = {
	complete: false,
	top: 100,
	bottom: 300,
	viewport: 800,
	optedOut: false,
	initial: false
};

describe('shouldFade', () => {
	it('hides a picture added later until it loads, wherever it is', () => {
		expect(shouldFade(base)).toBe(true);
		expect(shouldFade({ ...base, top: 2000, bottom: 2200 })).toBe(true);
	});
	it('never hides a picture that has loaded or failed', () => {
		expect(shouldFade({ ...base, complete: true })).toBe(false);
		expect(shouldFade({ ...base, complete: true, initial: true, top: 2000, bottom: 2200 })).toBe(
			false
		);
	});
	it('never hides a picture that opted out', () => {
		expect(shouldFade({ ...base, optedOut: true })).toBe(false);
	});
	it('leaves a server-rendered picture on screen alone, so a half-drawn one never blinks', () => {
		expect(shouldFade({ ...base, initial: true })).toBe(false);
		expect(shouldFade({ ...base, initial: true, top: -50, bottom: 20 })).toBe(false);
	});
	it('hides a server-rendered picture that is still off screen (a lazy one)', () => {
		expect(shouldFade({ ...base, initial: true, top: 900, bottom: 1100 })).toBe(true);
		expect(shouldFade({ ...base, initial: true, top: -400, bottom: -10 })).toBe(true);
	});
});
