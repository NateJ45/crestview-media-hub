import { describe, expect, it } from 'vitest';
import { splitKnockout } from './fan.js';
import {
	CAP,
	DESKTOP_PHASES,
	PHONE_PHASES,
	fitLines,
	guessWidth,
	isBlankHero,
	knockoutLineCount,
	nextRest,
	phaseAt
} from './reel-fit.js';

describe('knockoutLineCount', () => {
	it('keeps the default three words on three lines, landscape or portrait', () => {
		expect(knockoutLineCount('Make Sunday happen', false)).toBe(3);
		expect(knockoutLineCount('Make Sunday happen', true)).toBe(3);
		expect(splitKnockout('Make Sunday happen', 3)).toEqual(['Make', 'Sunday', 'happen']);
	});
	it('gives longer text 2 to 4 lines, more on portrait, never more than the words', () => {
		const t = 'Serve the church every single Sunday morning';
		const land = knockoutLineCount(t, false);
		const port = knockoutLineCount(t, true);
		expect(land).toBeGreaterThanOrEqual(2);
		expect(land).toBeLessThanOrEqual(3);
		expect(port).toBeGreaterThanOrEqual(land);
		expect(port).toBeLessThanOrEqual(4);
		expect(knockoutLineCount('Hello', true)).toBe(1);
		expect(knockoutLineCount('Two words', false)).toBe(2);
	});
});

describe('fitLines', () => {
	it('scales each line on its own to 94% of the width when the stack fits', () => {
		const out = fitLines([400, 800], 1000, 4000);
		expect(out[0].size * 4).toBeCloseTo(940);
		expect(out[1].size * 8).toBeCloseTo(940);
	});
	it('scales all lines down together when taller than 92% of the stage', () => {
		const widths = [150, 300, 250];
		const out = fitLines(widths, 1440, 900);
		const caps = out.reduce((a, l) => a + l.size * CAP, 0);
		expect(caps + 0.02 * 900 * 2).toBeLessThanOrEqual(0.92 * 900 + 0.001);
		const spans = widths.map((w, i) => (out[i].size * w) / 100);
		expect(spans[0]).toBeCloseTo(spans[1], 5);
		expect(spans[1]).toBeCloseTo(spans[2], 5);
		expect(spans[0]).toBeLessThan(0.94 * 1440);
	});
	it('centres the block vertically with the gap between lines', () => {
		const out = fitLines([500, 500], 1000, 1000);
		const top = out[0].baseline - out[0].size * CAP;
		const bottom = out[1].baseline;
		expect(top).toBeCloseTo(1000 - bottom, 5);
		expect(out[1].baseline - out[1].size * CAP - out[0].baseline).toBeCloseTo(20, 5);
	});
	it('stretches a short portrait stack by one factor, capped, centred in the free space', () => {
		const stretch = { top: 72, bottom: 700 };
		const out = fitLines([300, 400, 300], 390, 844, { stretch });
		expect(out[0].scaleY).toBeGreaterThan(1);
		expect(out[0].scaleY).toBeLessThanOrEqual(2.8);
		expect(new Set(out.map((l) => l.scaleY)).size).toBe(1);
		const top = out[0].baseline - out[0].size * CAP * out[0].scaleY;
		expect(top - 72).toBeCloseTo(700 - out[2].baseline, 5);
		expect(fitLines([300, 400, 300], 1440, 900)[0].scaleY).toBe(1);
	});
	it('handles no lines and a zero width', () => {
		expect(fitLines([], 100, 100)).toEqual([]);
		expect(fitLines([0], 100, 100)[0].size).toBeGreaterThan(0);
	});
	it('guesses a width from the letters', () => {
		expect(guessWidth('ABCD')).toBeGreaterThan(guessWidth('AB'));
	});
});

describe('phases', () => {
	it('holds, zooms, goes full bleed, then rises in (desktop)', () => {
		expect(phaseAt(0.05, DESKTOP_PHASES).zoom).toBe(0);
		expect(phaseAt(0.37, DESKTOP_PHASES).zoom).toBeCloseTo(0.5, 5);
		expect(phaseAt(0.7, DESKTOP_PHASES)).toMatchObject({ zoom: 1, content: 0 });
		expect(phaseAt(0.86, DESKTOP_PHASES).content).toBeCloseTo(0.5, 5);
		expect(phaseAt(1, DESKTOP_PHASES).content).toBe(1);
	});
	it('uses the phone phases on the section progress, resting in the full-bleed window', () => {
		expect(phaseAt(0.325, PHONE_PHASES).zoom).toBeCloseTo(0.5, 5);
		for (const ph of [PHONE_PHASES, DESKTOP_PHASES]) {
			expect(ph.snap[1]).toBeGreaterThan(ph.zoomEnd);
			expect(ph.snap[1]).toBeLessThan(ph.contentStart);
		}
	});
	it('shows the cue only at the top', () => {
		expect(phaseAt(0.02, DESKTOP_PHASES).cue).toBe(true);
		expect(phaseAt(0.04, DESKTOP_PHASES).cue).toBe(false);
	});
	it('finds the next resting point', () => {
		expect(nextRest(0, DESKTOP_PHASES.snap)).toBe(0.7);
		expect(nextRest(0.7, DESKTOP_PHASES.snap)).toBe(1);
		expect(nextRest(1, DESKTOP_PHASES.snap)).toBe(1);
	});
});

describe('isBlankHero', () => {
	it('is blank only when neither the knockout nor the words show', () => {
		expect(isBlankHero(0, 0)).toBe(true);
		expect(isBlankHero(1, 0)).toBe(false); // letters, or full bleed footage by design
		expect(isBlankHero(0, 1)).toBe(false); // finished state
		expect(isBlankHero(1, 1)).toBe(false);
	});

	it('the phase state is right at progress 0 and 1 without a scroll event', () => {
		for (const ph of [DESKTOP_PHASES, PHONE_PHASES]) {
			expect(phaseAt(0, ph)).toEqual({ zoom: 0, content: 0, cue: true });
			expect(phaseAt(1, ph)).toEqual({ zoom: 1, content: 1, cue: false });
		}
	});
});
