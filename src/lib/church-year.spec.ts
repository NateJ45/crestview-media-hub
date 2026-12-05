import { describe, expect, it } from 'vitest';
import { addDays, easterOf, isReformationSunday, sundayKey, yearDay } from './church-year.js';

describe('church year', () => {
	it('finds Easter by the Gregorian computus', () => {
		expect(easterOf(2024)).toBe('2024-03-31');
		expect(easterOf(2025)).toBe('2025-04-20');
		expect(easterOf(2026)).toBe('2026-04-05');
		expect(easterOf(2027)).toBe('2027-03-28');
		expect(easterOf(2038)).toBe('2038-04-25');
	});

	it('names the seasons of 2026-27', () => {
		expect(yearDay('2026-11-29').season).toBe('advent');
		expect(yearDay('2026-11-29').label).toBe('First Sunday of Advent');
		expect(yearDay('2026-12-25').feast).toBe('Christmas Day');
		expect(yearDay('2027-01-03').season).toBe('christmas');
		expect(yearDay('2027-01-10').season).toBe('epiphany');
		expect(yearDay('2027-02-10').feast).toBe('Ash Wednesday');
		expect(yearDay('2027-02-14').season).toBe('lent');
		expect(yearDay('2027-03-21').season).toBe('holy-week');
		expect(yearDay('2027-03-28').feast).toBe('Easter Day');
		expect(yearDay('2027-05-16').feast).toBe('The Day of Pentecost');
		expect(yearDay('2027-06-20').season).toBe('after-pentecost');
	});

	it('keys each Sunday for its collect', () => {
		expect(sundayKey('2026-12-06')).toBe('advent-2');
		expect(sundayKey('2026-12-09')).toBe('advent-2'); // mid-week: that week's Sunday
		expect(sundayKey('2027-02-14')).toBe('lent-1');
		expect(sundayKey('2027-03-07')).toBe('lent-4');
		expect(sundayKey('2027-03-14')).toBe('lent-5');
		expect(sundayKey('2027-04-04')).toBe('easter-2');
		expect(sundayKey('2027-05-23')).toBe('trinity');
		expect(sundayKey('2027-11-21')).toBe('proper-29');
	});

	it('runs Proper numbers upward by the week after Trinity', () => {
		const first = sundayKey('2027-05-30');
		const next = sundayKey(addDays('2027-05-30', 7));
		expect(Number(next.split('-')[1])).toBe(Number(first.split('-')[1]) + 1);
	});

	it('every date of a few years has a season and a key', () => {
		for (let d = '2026-01-01'; d < '2029-01-01'; d = addDays(d, 1)) {
			const y = yearDay(d);
			expect(y.season).toBeTruthy();
			expect(y.key).toMatch(/^[a-z0-9-]+$/);
		}
	});

	it('knows Reformation Sunday', () => {
		expect(isReformationSunday('2027-10-31')).toBe(true);
		expect(isReformationSunday('2027-10-24')).toBe(false);
	});
});
