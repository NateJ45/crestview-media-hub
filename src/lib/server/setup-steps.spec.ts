// The "Switching it on" cards: "Not now" is remembered per person in first_run (no new table),
// and a card goes once put away or once every step is done.
import { describe, expect, it } from 'vitest';
import { firstRunSteps, showFirstRun } from '#lib/first-run.js';
import { isSetupCardId, setupCards, visibleSetupCards, type SetupFacts } from '#lib/setup-steps.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { firstRunFor, markStep } from './first-run';

const off: SetupFacts = { pushKeys: false, pushMode: 'off', formsInApp: false, emailsTried: false };

describe('setup cards', () => {
	it('has three steps at most on each card, and a card id for each', () => {
		for (const c of setupCards(off)) {
			expect(c.steps.length).toBeLessThanOrEqual(3);
			expect(isSetupCardId(c.id)).toBe(true);
		}
		expect(isSetupCardId('learn')).toBe(false);
	});

	it('has no card for the forms or the short emails (both on, the Sheet retired)', () => {
		expect(setupCards(off).map((c) => c.id)).toEqual(['setup-push']);
	});

	it('reads progress from what the hub can see', () => {
		const push = (f: SetupFacts) => setupCards(f)[0].steps.map((s) => s.done);
		expect(push(off)).toEqual([false, false, false]);
		expect(push({ ...off, pushKeys: true, pushMode: 'test' })).toEqual([true, true, false]);
		expect(push({ ...off, pushKeys: true, pushMode: 'on' })).toEqual([true, true, true]);
		// A mode left on with no keys is not progress.
		expect(push({ ...off, pushMode: 'on' })).toEqual([false, false, false]);
	});

	it('drops a card that is put away or finished', () => {
		expect(visibleSetupCards(off, []).map((c) => c.id)).toEqual(['setup-push']);
		expect(visibleSetupCards(off, ['setup-push'])).toEqual([]);
		const done = visibleSetupCards({ ...off, pushKeys: true, pushMode: 'on' }, []);
		expect(done.map((c) => c.id)).not.toContain('setup-push');
	});

	it('remembers "Not now" per person in first_run, apart from Get set up', async () => {
		const db = memoryD1();
		await markStep(db, 'Pat', 'setup-push');
		await markStep(db, 'Pat', 'setup-push');
		expect((await firstRunFor(db, 'Pat')).done).toEqual(['setup-push']);
		expect((await firstRunFor(db, 'Sam')).done).toEqual([]);
		// The Get set up card still wants its own steps.
		expect(showFirstRun(await firstRunFor(db, 'Pat'), false)).toBe(true);
		for (const s of firstRunSteps(false)) await markStep(db, 'Pat', s.id);
		expect(showFirstRun(await firstRunFor(db, 'Pat'), false)).toBe(false);
	});
});
