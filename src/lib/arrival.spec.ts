import { describe, expect, it } from 'vitest';
import { ARRIVE_MINUTES, weekPhase } from './arrival';

describe('weekPhase', () => {
	// 2026-11-29 is a Sunday.
	const SUNDAY = '2026-11-29';
	it('follows the days of the week before a Sunday', () => {
		expect(weekPhase('2026-11-22', SUNDAY)).toBe('early'); // the Sunday before
		expect(weekPhase('2026-11-23', SUNDAY)).toBe('early'); // Monday
		expect(weekPhase('2026-11-25', SUNDAY)).toBe('early'); // Wednesday
		expect(weekPhase('2026-11-26', SUNDAY)).toBe('close'); // Thursday
		expect(weekPhase('2026-11-28', SUNDAY)).toBe('close'); // Saturday
		expect(weekPhase(SUNDAY, SUNDAY)).toBe('day');
	});
	it('is later when the Sunday is more than a week off, or there is none', () => {
		expect(weekPhase('2026-11-21', SUNDAY)).toBe('later');
		expect(weekPhase('2026-11-22', null)).toBe('later');
	});
	it('keeps the role guide offsets', () => {
		expect(ARRIVE_MINUTES).toEqual({
			Sound: 60,
			ProPresenter: 45,
			Stream: 45,
			Camera: 30,
			Photo: 30,
			Video: 30
		});
	});
});
