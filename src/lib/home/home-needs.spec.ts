// Home's "Needs you" rows (home-needs.ts): the first few, the full count, and where each opens.
import { describe, expect, it } from 'vitest';
import { HOME_NEEDS, homeNeedRows } from './home-needs.js';

type Row = Parameters<typeof homeNeedRows>[0][number];
const row = (n: number, over: Partial<Row> = {}): Row => ({
	id: `r${n}`,
	key: 'gaps',
	title: `Row ${n}`,
	detail: '',
	href: `/admin/place/${n}`,
	decide: null,
	...over
});

describe('homeNeedRows', () => {
	it('draws the first few and counts them all', () => {
		const out = homeNeedRows(
			Array.from({ length: 11 }, (_, i) => row(i)),
			'/admin'
		);
		expect(out.rows.map((r) => r.id)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
		expect(out.rows).toHaveLength(HOME_NEEDS);
		expect(out.total).toBe(11);
	});

	it('opens the queue for a row settled there, and its own page for any other', () => {
		const decide = { kind: 'swap' } as unknown as Row['decide'];
		const out = homeNeedRows([row(1, { decide }), row(2)], '/admin/creative');
		expect(out.rows.map((r) => r.href)).toEqual(['/admin/creative', '/admin/place/2']);
	});

	it('is empty, not failed, when nothing waits', () => {
		expect(homeNeedRows([], '/admin')).toEqual({ rows: [], total: 0 });
	});
});
