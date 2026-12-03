// The stale message names who changed a job and when, when the Schedule changes log knows.
import { describe, expect, it } from 'vitest';
import { agoWords, whoChanged } from './admin-actions';

const NOW = Date.parse('2026-12-03T12:00:00.000Z');
const entry = (over: Record<string, string> = {}) => ({
	when: '2026-12-03T11:58:00.000Z',
	date: '2026-12-06',
	job: 'Traditional Camera',
	was: 'Sam',
	now: 'Pat',
	by: 'Jordan (app)',
	...over
});

describe('whoChanged', () => {
	it('finds the change that made the job say what it says now', () => {
		expect(whoChanged([entry()], '2026-12-06', 'tradCamera', 'Pat', NOW)).toEqual({
			by: 'Jordan',
			ago: '2 minutes ago'
		});
	});

	it('is null when the log has not caught up, or is for another job or Sunday', () => {
		expect(whoChanged([entry({ now: 'Sam' })], '2026-12-06', 'tradCamera', 'Pat', NOW)).toBeNull();
		expect(whoChanged([entry()], '2026-12-13', 'tradCamera', 'Pat', NOW)).toBeNull();
		expect(whoChanged([entry()], '2026-12-06', 'tradSound', 'Pat', NOW)).toBeNull();
		expect(whoChanged([entry({ by: '' })], '2026-12-06', 'tradCamera', 'Pat', NOW)).toBeNull();
	});

	it('leaves the time out when it is old or unreadable', () => {
		expect(agoWords('2026-12-01T12:00:00.000Z', NOW)).toBe('');
		expect(agoWords('nonsense', NOW)).toBe('');
		expect(agoWords('2026-12-03T09:00:00.000Z', NOW)).toBe('3 hours ago');
		expect(agoWords('2026-12-03T11:59:00.000Z', NOW)).toBe('1 minute ago');
	});
});
