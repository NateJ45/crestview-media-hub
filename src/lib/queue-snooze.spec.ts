import { describe, expect, it } from 'vitest';
import { hiddenNow, snoozeOptions, snoozeUntil } from './queue-snooze.js';

// Tuesday 2026-12-15 (any day does; the sums are by calendar date).
const today = '2026-12-15';

describe('snoozeUntil', () => {
	it('adds one, three or seven days to a row with no date', () => {
		expect(snoozeUntil('tomorrow', today)).toBe('2026-12-16');
		expect(snoozeUntil('three-days', today)).toBe('2026-12-18');
		expect(snoozeUntil('next-week', today)).toBe('2026-12-22');
	});

	it('never goes past the day the row is about', () => {
		// Sunday 20 December: "next week" would be the 22nd, so it comes back on the 20th.
		expect(snoozeUntil('next-week', today, '2026-12-20')).toBe('2026-12-20');
		expect(snoozeUntil('three-days', today, '2026-12-20')).toBe('2026-12-18');
		expect(snoozeUntil('next-week', today, '2026-12-16T09:00:00Z')).toBe('2026-12-16');
	});

	it('cannot put off a row about today or a day gone', () => {
		expect(snoozeUntil('tomorrow', today, today)).toBeNull();
		expect(snoozeUntil('tomorrow', today, '2026-12-01')).toBeNull();
	});
});

describe('snoozeOptions', () => {
	it('offers all three for an undated row', () => {
		expect(snoozeOptions(today).map((o) => o.choice)).toEqual([
			'tomorrow',
			'three-days',
			'next-week'
		]);
	});
	it('drops a choice that would land where the one before did', () => {
		// The row is about the 17th: tomorrow is the 16th, the others are capped to the 17th.
		expect(snoozeOptions(today, '2026-12-17').map((o) => [o.choice, o.until])).toEqual([
			['tomorrow', '2026-12-16'],
			['three-days', '2026-12-17']
		]);
	});
	it('offers nothing for a row about today', () => {
		expect(snoozeOptions(today, today)).toEqual([]);
	});
});

describe('hiddenNow', () => {
	it('hides a row until its day, then it is back by itself', () => {
		expect(hiddenNow({}, '2026-12-18', '2026-12-17')).toBe(true);
		expect(hiddenNow({}, '2026-12-18', '2026-12-18')).toBe(false);
		expect(hiddenNow({}, '2026-12-18', '2026-12-30')).toBe(false);
	});
	it('is never hidden on or after the day the row is about, whatever was stored', () => {
		expect(hiddenNow({ date: '2026-12-17' }, '2026-12-22', '2026-12-17')).toBe(false);
		expect(hiddenNow({ date: '2026-12-17' }, '2026-12-22', '2026-12-16')).toBe(true);
	});
	it('is not hidden with no snooze', () => {
		expect(hiddenNow({}, undefined, today)).toBe(false);
	});
});
