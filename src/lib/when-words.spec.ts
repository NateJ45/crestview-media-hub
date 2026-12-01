import { describe, expect, it } from 'vitest';
import { versionStamp } from './when-words';

const now = new Date('2026-12-05T12:00:00Z');

describe('versionStamp', () => {
	it('uses church time, no leading zero, lower-case am/pm', () => {
		expect(versionStamp('2026-12-01T21:03:28.751Z', now)).toBe('1 Dec, 4:03 pm');
		expect(versionStamp('2026-07-04T13:05:00Z', now)).toBe('4 Jul, 9:05 am');
	});
	it('adds the year only when it is not the current one', () => {
		expect(versionStamp('2025-12-01T21:03:00Z', now)).toBe('1 Dec 2025, 4:03 pm');
	});
	it('handles noon, midnight and a bad date', () => {
		expect(versionStamp('2026-12-01T17:00:00Z', now)).toBe('1 Dec, 12:00 pm');
		expect(versionStamp('2026-12-01T05:30:00Z', now)).toBe('1 Dec, 12:30 am');
		expect(versionStamp('nope', now)).toBe('');
	});
});
