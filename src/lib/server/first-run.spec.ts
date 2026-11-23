// "Get set up" over the real migrations (node:sqlite): steps are kept per person, only ever
// added, and the card goes once every step it offers is done or the person says "Not now".
import { beforeEach, describe, expect, it } from 'vitest';
import { firstRunSteps, isFirstRunStep, showFirstRun } from '#lib/first-run.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { dismissFirstRun, firstRunFor, markStep, resetFirstRun } from './first-run';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('first run', () => {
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
