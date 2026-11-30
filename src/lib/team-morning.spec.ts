// The Sunday-morning layout's rules: when it shows, the arrive time, the fixes per job.
import { describe, expect, it } from 'vitest';
import { FIXES, TROUBLESHOOTING_HREF, arriveBy, fixesFor, servingToday } from './team-morning';

const job = (over: Partial<Parameters<typeof arriveBy>[0][number]> = {}) => ({
	role: 'Sound',
	service: 'Traditional',
	tone: 'sound' as const,
	time: '11:00',
	arrive: '10:15',
	room: 'Main Sanctuary',
	...over
});

describe('servingToday', () => {
	it('is true only on the day of your next Sunday with a job', () => {
		expect(servingToday({ date: '2026-11-22', jobs: [job()] }, '2026-11-22')).toBe(true);
		expect(servingToday({ date: '2026-11-29', jobs: [job()] }, '2026-11-22')).toBe(false);
		expect(servingToday({ date: '2026-11-22', jobs: [] }, '2026-11-22')).toBe(false);
		expect(servingToday(null, '2026-11-22')).toBe(false);
	});
});

describe('arriveBy', () => {
	it('takes the earliest arrive (or service) time across your jobs, with am or pm', () => {
		expect(arriveBy([job(), job({ service: 'Contemporary', time: '9:00', arrive: '8:15' })])).toBe(
			'8:15 am'
		);
		expect(arriveBy([job({ arrive: null })])).toBe('11:00 am');
		expect(arriveBy([job({ arrive: null, time: null })])).toBeNull();
		// An evening service on a 24-hour clock reads 6:45 pm, never 18:45 pm or 6:45 am.
		expect(arriveBy([job({ time: '19:30', arrive: '18:45' })])).toBe('6:45 pm');
		expect(arriveBy([job({ time: '19:30', arrive: null })])).toBe('7:30 pm');
	});
});

describe('fixes', () => {
	it('lists your jobs fixes in order, no repeats, at most four', () => {
		expect(fixesFor(['pp']).map((f) => f.href)).toEqual(FIXES.pp.map((f) => f.href));
		expect(fixesFor(['sound', 'stream'])).toHaveLength(4);
		expect(fixesFor(['sound', 'sound'])).toHaveLength(FIXES.sound.length);
		expect(fixesFor([])).toEqual([]);
	});

	it('only links inside the troubleshooting guides', () => {
		for (const list of Object.values(FIXES))
			for (const f of list) expect(f.href.startsWith(`${TROUBLESHOOTING_HREF}/`)).toBe(true);
	});
});
