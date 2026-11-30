import { describe, expect, it } from 'vitest';
import { groupByDay } from './day-groups';

describe('groupByDay', () => {
	const rows = [
		{ date: '2026-11-30', n: 1 },
		{ date: '2026-11-30', n: 2 },
		{ date: '2026-12-01', n: 3 },
		{ date: '2026-12-06', n: 4 }
	];
	it('groups in order and marks today and tomorrow', () => {
		const g = groupByDay(rows, '2026-11-30');
		expect(g.map((x) => [x.label, x.today, x.items.length])).toEqual([
			['Today', true, 2],
			['Tomorrow', false, 1],
			['Sun, Dec 6', false, 1]
		]);
		expect(g[0].sub).toBe('Mon, Nov 30');
	});
	it('has no Today when nothing falls on it', () => {
		expect(groupByDay(rows, '2026-11-20').some((x) => x.today)).toBe(false);
		expect(groupByDay([], '2026-11-20')).toEqual([]);
	});
});
