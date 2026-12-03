import { describe, expect, it } from 'vitest';
import {
	DEFAULT_VERSES,
	NIV_CREDIT,
	VERSE_LIMITS,
	resolveVerses,
	validateVerseItems,
	validateVerseSettings,
	verseCaption,
	verseFor,
	type Verse
} from './daily-verse';

const list: Verse[] = [
	{ id: 'a', ref: 'Placeholder 1:1', text: 'One.', version: 'BSB', credit: '' },
	{ id: 'b', ref: 'Placeholder 1:2', text: 'Two.', version: 'BSB', credit: '' },
	{ id: 'c', ref: 'Placeholder 1:3', text: 'Three.', version: 'BSB', credit: '' }
];

describe('the built-in verses', () => {
	it('are about two months of short verses, each with a translation and unique id', () => {
		expect(DEFAULT_VERSES.length).toBeGreaterThanOrEqual(60);
		expect(new Set(DEFAULT_VERSES.map((v) => v.id)).size).toBe(DEFAULT_VERSES.length);
		for (const v of DEFAULT_VERSES) {
			expect(v.ref).toMatch(/ \d+:\d+(-\d+)?$/);
			expect(verseCaption(v)).toMatch(/, BSB$/);
			expect(v.credit).toBe('');
			expect(v.ref.length).toBeLessThanOrEqual(VERSE_LIMITS.ref);
			expect(v.text.length).toBeLessThanOrEqual(VERSE_LIMITS.text);
			// Starts with a capital and has no unpaired quotation marks.
			expect(v.text[0]).toMatch(/[A-Z“]/);
			expect((v.text.match(/“/g) ?? []).length).toBe((v.text.match(/”/g) ?? []).length);
			expect(v.text).not.toMatch(/—/);
		}
	});
});

describe('verseFor', () => {
	it('moves one a day, everyone the same, and wraps without a jump at New Year', () => {
		expect(verseFor(list, '2026-01-01').id).toBe('a');
		expect(verseFor(list, '2026-01-02').id).toBe('b');
		expect(verseFor(list, '2026-01-04').id).toBe('a');
		const dec31 = list.findIndex((v) => v.id === verseFor(list, '2026-12-31').id);
		expect(verseFor(list, '2027-01-01').id).toBe(list[(dec31 + 1) % list.length].id);
		expect(verseFor(list, '2025-12-31').id).toBe('c');
	});

	it('falls back on a bad date or an empty list', () => {
		expect(verseFor(list, 'not a date').id).toBe('a');
		expect(verseFor([], '2026-03-01')).toBe(verseFor(DEFAULT_VERSES, '2026-03-01'));
	});
});

describe('translation and credit line', () => {
	it("the NIV is refused without Biblica's notice, and kept with it", () => {
		expect(validateVerseSettings({ version: 'NIV', credit: '' })).toMatchObject({
			ok: false,
			field: 'credit'
		});
		expect(validateVerseSettings({ version: 'NIV', credit: NIV_CREDIT }).ok).toBe(true);
		expect(validateVerseSettings({ version: 'BSB', credit: '' }).ok).toBe(true);
		expect(validateVerseSettings({ version: 'x'.repeat(13), credit: '' }).ok).toBe(false);
	});

	it("readers get the list's settings; a list saved before them shows no label", () => {
		const items = [{ id: 'x', ref: 'Placeholder 2:1', text: 'Kept.' }];
		const niv = resolveVerses({ items, version: 'NIV', credit: NIV_CREDIT })[0];
		expect(verseCaption(niv)).toBe('Placeholder 2:1, NIV');
		expect(niv.credit).toBe(NIV_CREDIT);
		expect(verseCaption(resolveVerses({ items })[0])).toBe('Placeholder 2:1');
		// An invalid list falls back to the built-in verses with their own BSB label, never NIV.
		const fallback = resolveVerses({ items: [], version: 'NIV', credit: NIV_CREDIT });
		expect(fallback[0].version).toBe('BSB');
		expect(fallback[0].credit).toBe('');
		// A stored NIV list that lost its notice is never shown: the built-in list is.
		expect(resolveVerses({ items, version: 'NIV', credit: '' })).toEqual(DEFAULT_VERSES);
	});
});

describe('stored lists', () => {
	it('keep only live verses in order, and read the defaults when invalid', () => {
		const meta = {
			items: [
				{ id: 'x', ref: 'Placeholder 2:1', text: 'Kept.' },
				{ id: 'y', ref: 'Placeholder 2:2', text: 'Hidden.', archived: true }
			]
		};
		expect(resolveVerses(meta).map((v) => v.id)).toEqual(['x']);
		expect(resolveVerses({ items: [] })).toEqual(DEFAULT_VERSES);
		expect(resolveVerses(undefined)).toEqual(DEFAULT_VERSES);
	});

	it('refuse a list with every verse archived, or a verse too long', () => {
		expect(validateVerseItems([{ id: 'x', ref: 'P 1:1', text: 'T', archived: true }]).ok).toBe(
			false
		);
		const long = validateVerseItems([
			{ id: 'x', ref: 'P 1:1', text: 'w'.repeat(VERSE_LIMITS.text + 1) }
		]);
		expect(long.ok).toBe(false);
	});
});
