// Dates typed into the search. 2026-11-22 is a Sunday; 2026-11-25 a Wednesday.
import { describe, expect, it } from 'vitest';
import { comingSunday, dateInQuery, dateWords, shortDay } from './dates';

const SUN = '2026-11-22';
const WED = '2026-11-25';
const at = (q: string, today = WED) => dateInQuery(q, today)?.date ?? null;

describe('dateInQuery', () => {
	it('reads month and day either way round, with or without words around it', () => {
		expect(at('Dec 24')).toBe('2026-12-24');
		expect(at('december 24th')).toBe('2026-12-24');
		expect(at('24 Dec')).toBe('2026-12-24');
		expect(at('24th of December')).toBe('2026-12-24');
		expect(at('schedule dec 6')).toBe('2026-12-06');
		expect(at('12/24')).toBe('2026-12-24');
		expect(at('1/3/27')).toBe('2027-01-03');
	});

	it('takes the next one when no year is given', () => {
		expect(at('Nov 1')).toBe('2027-11-01');
		expect(at('Nov 25')).toBe('2026-11-25');
	});

	it('knows this, next and last Sunday', () => {
		expect(at('this sunday')).toBe('2026-11-29');
		expect(at('next Sunday')).toBe('2026-11-29');
		expect(at('next sunday', SUN)).toBe('2026-11-29');
		expect(at('this sunday', SUN)).toBe(SUN);
		expect(at('last sunday')).toBe(SUN);
		expect(at('last sunday', SUN)).toBe('2026-11-15');
	});

	it('knows Christmas Eve and Easter', () => {
		expect(at('christmas eve')).toBe('2026-12-24');
		expect(at('easter')).toBe('2027-03-28');
		expect(at('easter', '2026-01-10')).toBe('2026-04-05');
	});

	it('ignores words that are not dates', () => {
		expect(at('no sound')).toBeNull();
		expect(at('mic 2')).toBeNull();
		expect(at('2/30')).toBeNull();
		expect(at('13/1')).toBeNull();
		expect(at('sundays')).toBeNull();
	});
});

describe('date helpers', () => {
	it('names the coming Sunday and short days', () => {
		expect(comingSunday(WED)).toBe('2026-11-29');
		expect(comingSunday(SUN)).toBe(SUN);
		expect(shortDay('2026-12-24')).toBe('Thu, Dec 24');
		expect(dateWords('2026-12-06')).toEqual(['december 6', 'dec 6', '12/6']);
	});
});
