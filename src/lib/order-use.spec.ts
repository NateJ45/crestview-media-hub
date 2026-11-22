// Summing the usual order's counters for /admin/report.
import { describe, expect, it } from 'vitest';
import { orderUse, type UsageDay } from './order-use';

const rows: UsageDay[] = [
	{ day: '2026-08-01', counts: { 'order.view': 9 } },
	{ day: '2026-11-15', counts: { 'order.view': 2, 'order.service': 1, 'order.job': 2 } },
	{ day: '2026-11-22', counts: { 'order.view': 3, 'order.jump': 4 } }
];

describe('orderUse', () => {
	it('sums views and interactions inside the period only', () => {
		const u = orderUse(rows, '2026-11-22', 30);
		expect(u).toMatchObject({ views: 5, interactions: 7, days: 2 });
		expect(orderUse(rows, '2026-11-22', 365).views).toBe(14);
	});

	it('buckets the last eight weeks, oldest first, ending today', () => {
		const u = orderUse(rows, '2026-11-22', 30);
		expect(u.weekly).toHaveLength(8);
		expect(u.weekly[7]).toEqual({ from: '2026-11-16', views: 3, interactions: 4 });
		expect(u.weekly[6]).toEqual({ from: '2026-11-09', views: 2, interactions: 3 });
	});

	it('is all zeros with no rows', () => {
		const u = orderUse([], '2026-11-22', 90);
		expect(u).toMatchObject({ views: 0, interactions: 0, days: 0 });
		expect(u.weekly.every((w) => w.views === 0 && w.interactions === 0)).toBe(true);
	});
});
