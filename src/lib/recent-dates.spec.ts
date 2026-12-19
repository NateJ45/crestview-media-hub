import { describe, expect, it } from 'vitest';
import { openedDate, readDates, RECENT_MAX, withDate } from './recent-dates';

describe('recently opened dates', () => {
	it('reads the date from a service page and nothing else', () => {
		expect(openedDate('/my/schedule/2026-12-20')).toBe('2026-12-20');
		expect(openedDate('/my/schedule/2026-12-20/live')).toBe('2026-12-20');
		for (const p of ['/my/schedule', '/my/schedule/next', '/my/schedule/month', '/my'])
			expect(openedDate(p)).toBeNull();
	});
	it('puts the newest first, once, and keeps a handful', () => {
		expect(withDate(['2026-12-13', '2026-12-20'], '2026-12-20')).toEqual([
			'2026-12-20',
			'2026-12-13'
		]);
		const many = ['2026-01-04', '2026-01-11', '2026-01-18', '2026-01-25', '2026-02-01'];
		expect(withDate(many, '2026-02-08')).toHaveLength(RECENT_MAX);
	});
	it('reads back only dates', () => {
		expect(readDates(null)).toEqual([]);
		expect(readDates('not json')).toEqual([]);
		expect(readDates('{"a":1}')).toEqual([]);
		expect(readDates('["2026-12-20","/evil",3,"2026-12-20"]')).toEqual(['2026-12-20']);
	});
});
