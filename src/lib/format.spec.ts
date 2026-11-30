import { describe, expect, it } from 'vitest';
import { instantText, plural, pluralWord, whenText } from './format.js';

describe('plural', () => {
	it('uses the singular only for exactly one', () => {
		expect(plural(1, 'Sunday')).toBe('1 Sunday');
		expect(plural(0, 'Sunday')).toBe('0 Sundays');
		expect(plural(2, 'Sunday')).toBe('2 Sundays');
		expect(plural(2, 'person', 'people')).toBe('2 people');
		expect(pluralWord(1, 'lesson')).toBe('lesson');
		expect(pluralWord(3, 'lesson')).toBe('lessons');
	});
});

describe('whenText', () => {
	it('reads every stored shape, never printing the raw string', () => {
		for (const s of [
			'2026-11-22T10:15',
			'2026-11-22T10:15:00',
			'2026-11-22T10:15:00Z',
			'2026-11-22 10:15',
			'2026-11-22T10:15:00.000Z'
		])
			expect(whenText(s)).toBe('Sun, Nov 22, 10:15 am');
	});
	it('handles afternoon times and a date alone', () => {
		expect(whenText('2026-11-22T15:05')).toBe('Sun, Nov 22, 3:05 pm');
		expect(whenText('2026-12-24')).toBe('Thu, Dec 24');
	});
	it('gives back what it cannot read', () => {
		expect(whenText('soon')).toBe('soon');
	});
});

describe('instantText', () => {
	it('shows an instant in the church time, not UTC', () => {
		expect(instantText('2026-11-29T22:52:00.000Z')).toBe('Sun, Nov 29, 5:52 pm');
		expect(instantText('2026-07-05T02:10:00Z')).toBe('Sat, Jul 4, 10:10 pm');
	});
	it('hands back what it cannot read', () => {
		expect(instantText('')).toBe('');
		expect(instantText('soon')).toBe('soon');
	});
});
