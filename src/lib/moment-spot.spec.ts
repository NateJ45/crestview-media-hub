import { describe, expect, it } from 'vitest';
import { momentPlace } from './moment-place.js';
import { spotFree, type Box } from './moment-spot.js';

const box = (left: number, top: number, width: number, height: number): Box => ({
	left,
	top,
	right: left + width,
	bottom: top + height
});

describe('momentPlace', () => {
	it('is part of the home and Progress, a card over the other Academy pages, and nowhere else', () => {
		expect(momentPlace('/my/learn')).toBe('page');
		expect(momentPlace('/my/learn/progress')).toBe('page');
		expect(momentPlace('/my/learn/c/first-sunday/the-booth')).toBe('over');
		expect(momentPlace('/my/learn/library')).toBe('over');
		for (const p of ['/my', '/my/learning', '/wiki', '/admin/courses', '/my/help'])
			expect(momentPlace(p), p).toBeNull();
	});
});

describe('spotFree', () => {
	// A phone: the card just above the tab bar.
	const card = box(12, 640, 351, 110);

	it('is free over words and pictures, and with every control somewhere else', () => {
		expect(spotFree(card, [])).toBe(true);
		expect(spotFree(card, [box(16, 200, 343, 48), box(0, 764, 375, 48)])).toBe(true);
	});

	it('is taken by anything that can be pressed under it, even a corner of it', () => {
		expect(spotFree(card, [box(16, 660, 343, 48)])).toBe(false);
		expect(spotFree(card, [box(300, 600, 60, 44)])).toBe(false);
		// A whole row that runs under the card.
		expect(spotFree(card, [box(0, 500, 375, 400)])).toBe(false);
	});

	it('keeps a little room, so a near miss does not land on the card', () => {
		expect(spotFree(card, [box(16, 590, 343, 45)])).toBe(false);
		expect(spotFree(card, [box(16, 586, 343, 45)])).toBe(true);
	});

	it('looks past a control that is not drawn', () => {
		expect(spotFree(card, [box(100, 680, 0, 0)])).toBe(true);
	});
});
