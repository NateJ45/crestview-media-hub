import { describe, expect, it } from 'vitest';
import { shortDay } from './plan-words.js';

describe('shortDay', () => {
	it('words a plan as weekday, day and month on the church clock', () => {
		expect(shortDay('2026-12-08T15:00:00.000Z')).toBe('Tue, Dec 8');
	});
	it('uses the church day, not the UTC day, late in the evening', () => {
		// 03:00 UTC on the 9th is still the evening of the 8th in New York.
		expect(shortDay('2026-12-09T03:00:00.000Z')).toBe('Tue, Dec 8');
	});
	it('gives nothing for a bad time', () => {
		expect(shortDay('nope')).toBe('');
	});
});
