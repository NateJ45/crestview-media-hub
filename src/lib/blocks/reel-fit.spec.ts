import { describe, expect, it } from 'vitest';
import { splitKnockout } from './fan.js';
import {
	CAP,
	ZOOM,
	cueAt,
	fitLines,
	guessWidth,
	knockoutBox,
	knockoutLineCount,
	splitLede
} from './reel-fit.js';

describe('knockoutLineCount', () => {
	it('puts three words on three lines, or two in a very wide box', () => {
		expect(knockoutLineCount('Make Sunday happen', 1.1)).toBe(3);
		expect(knockoutLineCount('Make Sunday happen', 2.8)).toBe(2);
		expect(splitKnockout('Make Sunday happen', 3)).toEqual(['Make', 'Sunday', 'happen']);
	});
	it('gives longer text 2 to 4 lines, more in a tall box, never more than the words', () => {
		const t = 'Serve the church every single Sunday morning';
		const wide = knockoutLineCount(t, 2);
		const tall = knockoutLineCount(t, 1);
		expect(wide).toBeGreaterThanOrEqual(2);
		expect(wide).toBeLessThanOrEqual(3);
		expect(tall).toBeGreaterThanOrEqual(wide);
		expect(tall).toBeLessThanOrEqual(4);
		expect(knockoutLineCount('Hello', 1)).toBe(1);
		expect(knockoutLineCount('Two words', 3)).toBe(2);
	});
});

describe('knockoutBox', () => {
	it('stops above the real words, on a phone and on a desktop', () => {
		const phone = knockoutBox(390, 844, { top: 460, right: 370 });
		expect(phone.y + phone.height).toBeLessThanOrEqual(460);
		expect(phone.y).toBeGreaterThanOrEqual(120);
		const desk = knockoutBox(1280, 800, { top: 500, right: 1232 });
		expect(desk.y + desk.height).toBeLessThanOrEqual(500);
		expect(desk.width).toBeGreaterThan(1200);
	});
	it('sits beside the words on a short landscape screen', () => {
		const box = knockoutBox(844, 390, { top: 100, right: 480 });
		expect(box.x).toBeGreaterThan(480);
		expect(box.x + box.width).toBeLessThanOrEqual(844);
	});
	it('never collapses when the words take nearly everything', () => {
		expect(knockoutBox(320, 560, { top: 90, right: 300 }).height).toBe(40);
	});
});

describe('fitLines', () => {
	const box = { x: 20, y: 100, width: 1000, height: 4000 };
	it('scales each line on its own to the width of the box when the stack fits', () => {
		const out = fitLines([400, 800], box);
		expect(out[0].size * 4).toBeCloseTo(1000);
		expect(out[1].size * 8).toBeCloseTo(1000);
	});
	it('scales all lines down together to stay inside the box', () => {
		const short = { x: 0, y: 84, width: 1400, height: 400 };
		const out = fitLines([150, 300, 250], short);
		expect(out[0].baseline - out[0].size * CAP).toBeCloseTo(84, 5);
		expect(out[2].baseline).toBeCloseTo(484, 5);
		expect((out[0].size * 150) / 100).toBeLessThan(1400);
	});
	it('stretches a short stack by one factor, capped, centred in the box', () => {
		const tall = { x: 0, y: 128, width: 360, height: 500 };
		const out = fitLines([300, 400, 300], tall, { maxScale: 2.8 });
		expect(out[0].scaleY).toBeGreaterThan(1);
		expect(out[0].scaleY).toBeLessThanOrEqual(2.8);
		const top = out[0].baseline - out[0].size * CAP * out[0].scaleY;
		expect(top - 128).toBeCloseTo(628 - out[2].baseline, 5);
		expect(fitLines([300, 400, 300], tall)[0].scaleY).toBe(1);
	});
	it('handles no lines and a zero width', () => {
		expect(fitLines([], box)).toEqual([]);
		expect(fitLines([0], box)[0].size).toBeGreaterThan(0);
	});
	it('guesses a width from the letters', () => {
		expect(guessWidth('ABCD')).toBeGreaterThan(guessWidth('AB'));
	});
});

describe('splitLede', () => {
	it('splits after the first sentence', () => {
		expect(splitLede('We run the sound. No experience needed: you learn it.')).toEqual([
			'We run the sound.',
			'No experience needed: you learn it.'
		]);
	});
	it('keeps one sentence, or a time with a dot in it, whole', () => {
		expect(splitLede('Services at 9.30 and 11.')).toEqual(['Services at 9.30 and 11.', '']);
		expect(splitLede('  No full stop  ')).toEqual(['No full stop', '']);
	});
});

describe('scroll', () => {
	it('shows the cue only at the top', () => {
		expect(cueAt(0.02)).toBe(true);
		expect(cueAt(0.04)).toBe(false);
	});
	it('finishes the zoom before the runway ends', () => {
		expect(ZOOM.fadeFrom).toBeLessThan(ZOOM.end);
		expect(ZOOM.end).toBeLessThan(1);
	});
});
