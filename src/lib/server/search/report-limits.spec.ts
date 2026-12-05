// The palette's reports (a miss, a finished search, "Did this help?"): capped per person per
// day, and "how many people" is counted on the server, never taken from the browser.
// Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { recordMiss } from '../search-misses';
import { recordAskFeedback, repeatedGaps } from './ask-feedback';
import { repeatedMisses } from './loop';
import { REPORT_LIMITS, reportAllowed } from './report-limits';
import { seedSearch, TODAY } from './seed.testutil';

let db: Awaited<ReturnType<typeof seedSearch>>;
beforeEach(async () => {
	db = await seedSearch();
});

describe('people are counted on the server', () => {
	it('one person sending the same miss three times is one person', async () => {
		for (let i = 0; i < 3; i++) await recordMiss(db, 'organ blower', TODAY, 'guest:one');
		expect(await repeatedMisses(db, TODAY)).toEqual([]);
		await recordMiss(db, 'organ blower', TODAY, 'guest:two');
		await recordMiss(db, 'organ blower', TODAY, 'guest:three');
		expect((await repeatedMisses(db, TODAY)).map((m) => m.norm)).toEqual(['blower organ']);
	});

	it('the browser cannot say it is a new device', async () => {
		for (let i = 0; i < 3; i++)
			await recordAskFeedback(db, { q: 'hearing loop', vote: 'none', first: true }, TODAY);
		expect(await repeatedGaps(db, TODAY)).toEqual([]);
		for (let i = 0; i < 3; i++)
			await recordAskFeedback(db, { q: 'hearing loop', vote: 'none' }, TODAY, 'guest:one');
		expect(await repeatedGaps(db, TODAY)).toEqual([]);
	});

	it('never stores who asked: the person is only a hashed key that lapses', async () => {
		await recordMiss(db, 'organ blower', TODAY, 'Jordan');
		await reportAllowed(db, 'miss', 'Jordan');
		const dump = JSON.stringify(db.raw.prepare(`SELECT * FROM signin_limits`).all());
		expect(dump).not.toMatch(/jordan/i);
		expect(dump).not.toMatch(/organ/i);
	});
});

describe('a daily cap per person', () => {
	it.each(Object.keys(REPORT_LIMITS) as (keyof typeof REPORT_LIMITS)[])('%s', async (kind) => {
		const max = REPORT_LIMITS[kind];
		for (let i = 0; i < max; i++) expect(await reportAllowed(db, kind, 'guest:one')).toBe(true);
		expect(await reportAllowed(db, kind, 'guest:one')).toBe(false);
		// Someone else, and the same person tomorrow, are not held up.
		expect(await reportAllowed(db, kind, 'guest:two')).toBe(true);
		const tomorrow = Date.now() + 86_400_000 + 1000;
		expect(await reportAllowed(db, kind, 'guest:one', tomorrow)).toBe(true);
	});

	it('an empty person key is refused', async () => {
		expect(await reportAllowed(db, 'miss', '')).toBe(false);
	});
});
