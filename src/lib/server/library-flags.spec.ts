// "Flag as out of date" over the real migrations: one open flag per person and document, a
// coordinator's answer stamps the Checked date, nothing is deleted. Placeholder people only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	answerFlags,
	flagOutOfDate,
	hasOpenFlag,
	lastChecked,
	openFlagCount,
	openFlags
} from './library-flags';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
});

describe('library flags', () => {
	it('keeps one open flag per person and document', async () => {
		const first = await flagOutOfDate(db, 'doc1', 'Pat', 'The knob moved');
		const again = await flagOutOfDate(db, 'doc1', 'Pat', 'Again');
		expect(first.message).toMatch(/Thanks/);
		expect(again.message).toMatch(/already/);
		await flagOutOfDate(db, 'doc1', 'Jordan', '');
		expect(await openFlagCount(db)).toBe(1);
		expect(await hasOpenFlag(db, 'doc1', 'Pat')).toBe(true);
		expect(await hasOpenFlag(db, 'doc1', 'Sam')).toBe(false);
		const [one] = await openFlags(db);
		expect(one).toMatchObject({ docId: 'doc1', count: 2, notes: ['The knob moved'] });
	});

	it('refuses an anonymous flag and trims the note', async () => {
		expect((await flagOutOfDate(db, 'doc1', '', 'x')).ok).toBe(false);
		await flagOutOfDate(db, 'doc2', 'Pat', 'a'.repeat(500));
		expect((await openFlags(db))[0].notes[0]).toHaveLength(200);
	});

	it('is answered together, stamps the Checked date and keeps the rows', async () => {
		await flagOutOfDate(db, 'doc1', 'Pat', '');
		await flagOutOfDate(db, 'doc1', 'Jordan', '');
		expect(await lastChecked(db, 'doc1')).toBeNull();
		expect(await answerFlags(db, 'doc1', 'Sam', '2026-11-29T10:00:00.000Z')).toBe(2);
		expect(await openFlagCount(db)).toBe(0);
		expect(await lastChecked(db, 'doc1')).toBe('2026-11-29T10:00:00.000Z');
		// Flagging again afterwards opens a fresh one.
		await flagOutOfDate(db, 'doc1', 'Pat', '');
		expect(await openFlagCount(db)).toBe(1);
	});
});
