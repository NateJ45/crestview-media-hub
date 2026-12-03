import { describe, expect, it } from 'vitest';
import {
	backStep,
	fixedIt,
	nextStep,
	onLastStep,
	startWalk,
	walkKey,
	walkOutcome,
	type Walk
} from './guided-fix.js';

describe('guided fixes', () => {
	it('starts on the first step, or a later one the link asked for, never past the end', () => {
		expect(startWalk(3)).toEqual({ step: 0, end: null });
		expect(startWalk(3, 2)).toEqual({ step: 1, end: null });
		expect(startWalk(3, 9)).toEqual({ step: 2, end: null });
		expect(startWalk(3, 0)).toEqual({ step: 0, end: null });
		expect(startWalk(3, Number.NaN)).toEqual({ step: 0, end: null });
	});

	it('walks the steps in order, then ends at "Grab a coordinator"', () => {
		let w: Walk = startWalk(3);
		const seen: number[] = [w.step];
		while (!w.end) {
			w = nextStep(w, 3);
			if (!w.end) seen.push(w.step);
		}
		expect(seen).toEqual([0, 1, 2]);
		expect(w).toEqual({ step: 2, end: 'grab' });
		// Pressing again changes nothing.
		expect(nextStep(w, 3)).toEqual(w);
	});

	it('says when the next "Still broken" is the last one', () => {
		expect(onLastStep({ step: 1, end: null }, 3)).toBe(false);
		expect(onLastStep({ step: 2, end: null }, 3)).toBe(true);
		expect(onLastStep({ step: 2, end: 'grab' }, 3)).toBe(false);
		// A one-step card goes straight to the ending.
		expect(nextStep(startWalk(1), 1)).toEqual({ step: 0, end: 'grab' });
	});

	it('"Fixed it" ends calmly on the step that did it', () => {
		const w = fixedIt(nextStep(startWalk(4), 4));
		expect(w).toEqual({ step: 1, end: 'fixed' });
		expect(fixedIt(w)).toEqual(w);
		expect(nextStep(w, 4)).toEqual(w);
	});

	it('back is always there: ending to its step, step to the one before, first step leaves', () => {
		expect(backStep({ step: 2, end: 'grab' })).toEqual({ step: 2, end: null });
		expect(backStep({ step: 1, end: 'fixed' })).toEqual({ step: 1, end: null });
		expect(backStep({ step: 2, end: null })).toEqual({ step: 1, end: null });
		expect(backStep({ step: 0, end: null })).toBeNull();
	});

	it('tells the coordinators only from an ending, with the step reached (1-based)', () => {
		expect(walkOutcome('mic-silent', { step: 0, end: null })).toBeNull();
		expect(walkOutcome('mic-silent', { step: 1, end: 'fixed' })).toEqual({
			card: 'mic-silent',
			step: 2,
			fixed: true,
			stopping: false
		});
		expect(walkOutcome('mic-silent', { step: 4, end: 'grab' })).toEqual({
			card: 'mic-silent',
			step: 5,
			fixed: false,
			stopping: false
		});
	});

	it('counts the two endings only', () => {
		expect(walkKey({ step: 0, end: null })).toBeNull();
		expect(walkKey({ step: 0, end: 'fixed' })).toBe('walk.fixed');
		expect(walkKey({ step: 2, end: 'grab' })).toBe('walk.grab');
	});
});
