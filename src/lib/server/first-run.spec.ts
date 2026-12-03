// "Get set up" over the real migrations (node:sqlite): steps are kept per person, only ever
// added, and the card goes once every step it offers is done or the person says "Not now".
import { beforeEach, describe, expect, it } from 'vitest';
import {
	FIRST_RUN_GROUPS,
	FIRST_RUN_STEPS,
	firstRunSteps,
	isFirstRunStep,
	minutesWord,
	showFirstRun
} from '#lib/first-run.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { dismissFirstRun, firstRunFor, markStep, resetFirstRun } from './first-run';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('first run', () => {
	it('lists "Start here" before "Make it yours", each step with a time', () => {
		expect(FIRST_RUN_GROUPS.map((g) => g.title)).toEqual(['Start here', 'Make it yours']);
		expect(FIRST_RUN_STEPS.filter((s) => s.group === 'start').map((s) => s.id)).toEqual([
			'tour',
			'profile',
			'learn'
		]);
		expect(FIRST_RUN_STEPS.filter((s) => s.group === 'yours').map((s) => s.id)).toEqual([
			'appearance',
			'calendar',
			'home-screen'
		]);
		// The groups are in card order: no "yours" step before a "start" one.
		const order = FIRST_RUN_STEPS.map((s) => s.group);
		expect(order.lastIndexOf('start')).toBeLessThan(order.indexOf('yours'));
		expect(FIRST_RUN_STEPS.every((s) => s.minutes > 0)).toBe(true);
		expect(minutesWord(2)).toBe('2 min');
	});

	it('counts a skipped step like a done one: the card still goes', async () => {
		// "Skip" posts the same step as doing it; nobody is left with a card that never finishes.
		for (const s of firstRunSteps(true)) await markStep(db, 'Pat', s.id);
		expect(showFirstRun(await firstRunFor(db, 'Pat'), true)).toBe(false);
	});

	it('starts empty and shows the card', async () => {
		const s = await firstRunFor(db, 'Pat');
		expect(s).toEqual({ done: [], dismissed: false });
		expect(showFirstRun(s)).toBe(true);
	});

	it('keeps steps per person, once each', async () => {
		await markStep(db, 'Pat', 'appearance');
		await markStep(db, 'Pat', 'appearance');
		await markStep(db, 'Pat', 'learn');
		expect((await firstRunFor(db, 'Pat')).done).toEqual(['appearance', 'learn']);
		expect((await firstRunFor(db, 'Sam')).done).toEqual([]);
	});

	it('hides the card when every offered step is done, or after Not now', async () => {
		for (const s of firstRunSteps(false)) await markStep(db, 'Pat', s.id);
		const pat = await firstRunFor(db, 'Pat');
		// The feed is off: the calendar step is not offered, so Pat is done.
		expect(showFirstRun(pat, false)).toBe(false);
		// Switched on later, the calendar step brings the card back.
		expect(showFirstRun(pat, true)).toBe(true);
		await dismissFirstRun(db, 'Sam');
		expect(showFirstRun(await firstRunFor(db, 'Sam'))).toBe(false);
		// A step after Not now keeps it away.
		await markStep(db, 'Sam', 'learn');
		expect((await firstRunFor(db, 'Sam')).dismissed).toBe(true);
	});

	it('shows the card again after a reset from Settings, for that person only', async () => {
		await markStep(db, 'Pat', 'learn');
		await dismissFirstRun(db, 'Pat');
		await markStep(db, 'Sam', 'learn');
		expect(await resetFirstRun(db, 'Pat')).toEqual({ done: [], dismissed: false });
		expect(await firstRunFor(db, 'Pat')).toEqual({ done: [], dismissed: false });
		expect((await firstRunFor(db, 'Sam')).done).toEqual(['learn']);
	});

	it('knows only its own step ids', () => {
		expect(isFirstRunStep('calendar')).toBe(true);
		expect(isFirstRunStep('delete-everything')).toBe(false);
	});
});
