import { describe, expect, it } from 'vitest';
import { CHECKED_KEYS } from '#lib/hub-settings.js';
import { PANELS } from '#lib/panels/index.js';
import { TRAINERS } from '#lib/trainers.js';
import { DRILLS, DRILL_IDS } from './drills.js';
import { SHELVES, drillShelves, nextWords, ownFirst, shelfOf, shelfScreens } from './shelves.js';

describe('practice shelves', () => {
	it('puts every drill on exactly one shelf', () => {
		const ids = SHELVES.flatMap((s) => s.ids);
		expect(new Set(ids).size).toBe(ids.length);
		expect([...ids].sort()).toEqual([...DRILL_IDS].sort());
	});

	it('loses no drill the shelves do not name', () => {
		const extra = { ...DRILLS[0], id: 'on-cue' as const };
		const shelves = drillShelves([...DRILLS.filter((d) => d.id !== 'on-cue'), extra]);
		expect(shelves.flatMap((s) => s.drills).length).toBe(DRILLS.length);
	});

	it('leaves out a shelf with nothing on it', () => {
		const only = drillShelves(DRILLS.filter((d) => d.id === 'on-cue'));
		expect(only.map((s) => s.id)).toEqual(['slides']);
	});

	it('puts every practice screen on exactly one shelf, under the mark Hub settings keeps', () => {
		const screens = SHELVES.flatMap((s) => shelfScreens(s, PANELS));
		expect(screens).toHaveLength(TRAINERS.length + PANELS.length);
		expect(new Set(screens.map((s) => s.key)).size).toBe(screens.length);
		for (const s of screens) expect(CHECKED_KEYS, s.title).toContain(s.key);
	});

	it('leads each job with its own practice screen', () => {
		const first = (id: string) =>
			shelfScreens(
				SHELVES.find((s) => s.id === id)!,
				PANELS
			).map((s) => s.title);
		expect(first('sound')).toEqual(['Sound desk']);
		expect(first('slides')).toEqual(['Slides']);
		expect(first('stream')).toEqual(['Stream', 'Live production switcher']);
		expect(first('all')).toEqual([]);
	});

	it('puts the job you are on next first and moves nothing else', () => {
		expect(ownFirst(drillShelves(), shelfOf('ProPresenter')).map((s) => s.id)).toEqual([
			'slides',
			'sound',
			'stream',
			'creative',
			'all'
		]);
		expect(shelfOf('Camera')).toBe('stream');
		expect(shelfOf('Video')).toBe('creative');
	});

	it('keeps the booth order for somebody with no date, or a job with no shelf', () => {
		const order = SHELVES.map((s) => s.id);
		expect(ownFirst(drillShelves(), shelfOf(null)).map((s) => s.id)).toEqual(order);
		expect(ownFirst(drillShelves(), shelfOf('Standby')).map((s) => s.id)).toEqual(order);
	});

	it('says the next date in words, and that a newcomer is watching', () => {
		expect(nextWords({ date: '2027-01-10', role: 'Sound' })).toBe(
			'You are on Sound on Sunday, January 10.'
		);
		expect(nextWords({ date: '2026-12-24T00:00:00Z', role: 'Camera', shadow: true })).toBe(
			'You are watching Camera on Thursday, December 24.'
		);
	});
});
