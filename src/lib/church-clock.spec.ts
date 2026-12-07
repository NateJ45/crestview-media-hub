import { describe, expect, it } from 'vitest';
import { churchDay, churchTime, serverOffset } from './church-clock.js';

describe('churchTime', () => {
	it('reads Cincinnati time on a 12-hour clock with seconds', () => {
		// 14:41:07 UTC on 2 December is 9:41:07 AM Eastern Standard Time.
		expect(churchTime(new Date('2026-12-02T14:41:07Z'))).toEqual({
			hm: '9:41',
			s: '07',
			ampm: 'AM',
			zone: 'EST',
			day: 'Wed, Dec 2',
			spoken: '9:41:07 AM'
		});
	});

	it('follows daylight saving: EDT in summer, an hour ahead of the same UTC time in winter', () => {
		const summer = churchTime(new Date('2026-07-05T14:00:00Z'));
		expect(summer).toMatchObject({ hm: '10:00', ampm: 'AM', zone: 'EDT' });
		const winter = churchTime(new Date('2026-12-06T14:00:00Z'));
		expect(winter).toMatchObject({ hm: '9:00', ampm: 'AM', zone: 'EST' });
	});

	it('jumps at 2 AM on the nights the clocks change (2026)', () => {
		// Spring forward, Sunday 8 March: 1:59:59 EST is followed by 3:00:00 EDT.
		expect(churchTime(new Date('2026-03-08T06:59:59Z'))).toMatchObject({ hm: '1:59', zone: 'EST' });
		expect(churchTime(new Date('2026-03-08T07:00:00Z'))).toMatchObject({ hm: '3:00', zone: 'EDT' });
		// Fall back, Sunday 1 November: 1:59:59 EDT is followed by 1:00:00 EST.
		expect(churchTime(new Date('2026-11-01T05:59:59Z'))).toMatchObject({ hm: '1:59', zone: 'EDT' });
		expect(churchTime(new Date('2026-11-01T06:00:00Z'))).toMatchObject({ hm: '1:00', zone: 'EST' });
	});

	it('writes noon and midnight as 12', () => {
		expect(churchTime(new Date('2026-12-06T17:00:00Z'))).toMatchObject({ hm: '12:00', ampm: 'PM' });
		expect(churchTime(new Date('2026-12-06T05:00:00Z'))).toMatchObject({ hm: '12:00', ampm: 'AM' });
	});
});

describe('serverOffset', () => {
	const sent = Date.parse('2026-12-02T14:41:00.000Z');

	it('trusts the device when it is within the header rounding', () => {
		expect(serverOffset('Wed, 02 Dec 2026 14:41:00 GMT', sent, sent + 200)).toBe(0);
	});

	it('corrects a device clock that is minutes out', () => {
		// The server says 14:44:00 while the device thinks 14:41:00.1: three minutes slow.
		const off = serverOffset('Wed, 02 Dec 2026 14:44:00 GMT', sent, sent + 200);
		expect(off).toBe(180_400);
	});

	it('keeps the device clock when the header is missing or unreadable', () => {
		expect(serverOffset(null, sent, sent)).toBe(0);
		expect(serverOffset('not a date', sent, sent)).toBe(0);
	});
});

describe('churchDay', () => {
	it('gives the church day of an evening timestamp, not the UTC day', () => {
		// 7:30 pm EST on Sunday Dec 6 is 00:30 UTC on Dec 7.
		expect(churchDay('2026-12-07T00:30:00.000Z')).toBe('2026-12-06');
		// Summer (EDT): 9 pm on Jul 4 is 01:00 UTC on Jul 5.
		expect(churchDay('2027-07-05T01:00:00.000Z')).toBe('2027-07-04');
	});
	it('keeps a morning timestamp on the same day', () => {
		expect(churchDay('2026-12-06T15:00:00.000Z')).toBe('2026-12-06');
	});
	it('returns a plain date unchanged and survives a bad value', () => {
		expect(churchDay('2026-12-06')).toBe('2026-12-06');
		expect(churchDay('not a date')).toBe('not a date');
	});
});
