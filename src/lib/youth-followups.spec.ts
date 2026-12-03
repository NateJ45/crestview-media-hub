// The pure parts of the youth OK-to-post list and the term review (youth-ok.ts, youth-term.ts).
import { describe, expect, it } from 'vitest';
import { cleanFirstName, isOkRef, newOkRef } from './youth-ok';
import {
	cleanTermWords,
	isTermSlug,
	shiftTerm,
	term,
	termFrom,
	termOf,
	termWordsOf
} from './youth-term';

describe('cleanFirstName', () => {
	it('keeps a first name, a two-part first name and names with marks', () => {
		expect(cleanFirstName('  Rowan ')).toBe('Rowan');
		expect(cleanFirstName('Mary   Kate')).toBe('Mary Kate');
		expect(cleanFirstName("Zoë O'Neil-Ray")).toBe("Zoë O'Neil-Ray");
	});
	it('refuses surnames, numbers and contact details', () => {
		for (const s of [
			'Rowan Smith Jones',
			'Rowan 2',
			'r@x.com',
			'555-0100',
			'R.',
			'',
			'A'.repeat(25)
		])
			expect(cleanFirstName(s), s).toBeNull();
	});
});

describe('references', () => {
	it('reads back without 0/O or 1/I', () => {
		const r = newOkRef(new Uint8Array([0, 8, 22, 31]));
		expect(r).toBe('Y-AJY9');
		expect(isOkRef(r)).toBe(true);
		for (const bad of ['Y-AB0D', 'Y-ABID', 'y-abcd', 'Y-ABCDE', 'X-ABCD'])
			expect(isOkRef(bad)).toBe(false);
		for (let i = 0; i < 50; i++) expect(isOkRef(newOkRef())).toBe(true);
	});
});

describe('terms', () => {
	it('splits the year into spring, summer and fall', () => {
		expect(termOf('2026-12-02')).toEqual({
			slug: '2026-fall',
			words: 'Fall 2026',
			from: '2026-09-01',
			to: '2026-12-31'
		});
		expect(termOf('2028-02-10')).toMatchObject({ slug: '2028-spring', to: '2028-04-30' });
		expect(term('2027-summer')).toMatchObject({ from: '2027-05-01', to: '2027-08-31' });
		expect(shiftTerm(term('2026-fall'), 1).slug).toBe('2027-spring');
		expect(shiftTerm(term('2027-spring'), -1).slug).toBe('2026-fall');
		expect(termFrom('nonsense', '2026-06-01').slug).toBe('2026-summer');
		expect(isTermSlug('2026-winter')).toBe(false);
	});
	it('cleans the written part, worries as a small number or blank', () => {
		expect(cleanTermWords({ wentWell: ' Polls ', change: '', worries: '' })).toEqual({
			ok: true,
			value: { wentWell: 'Polls', change: '', worries: null }
		});
		expect(cleanTermWords({ worries: '3' })).toMatchObject({ ok: true, value: { worries: 3 } });
		expect(cleanTermWords({ worries: '-1' })).toEqual({ ok: false, field: 'worries' });
		expect(cleanTermWords({ worries: '100' })).toEqual({ ok: false, field: 'worries' });
		expect(cleanTermWords({ change: 'x'.repeat(1001) })).toEqual({ ok: false, field: 'change' });
		expect(termWordsOf({ change: 'Keep', worries: 'odd' })).toEqual({
			wentWell: '',
			change: '',
			worries: null
		});
	});
});
