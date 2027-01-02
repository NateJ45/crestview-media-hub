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

	it('opens the person who signed up, where the answer is written', () => {
		const href = '/admin/enquiries?open=7';
		const signUp = row(1, { key: 'enquiries', decide: 'enquiry', href } as Partial<Row>);
		expect(homeNeedRows([signUp], '/admin').rows[0]).toMatchObject({ action: 'Answer', href });
	});

	it('settles an open job beside its row, for a leader who may fill it', () => {
		const gap = { key: 'open', decide: 'gap', gap: '2027-01-03:contSound', date: '2027-01-03' };
		const open = row(1, gap as Partial<Row>);
		const mine = homeNeedRows([open], '/admin', () => true).rows[0];
		expect(mine.fill).toEqual({
			date: '2027-01-03',
			rowId: '2027-01-03',
			slot: 'contSound',
			job: 'Sound',
			day: 'Sun, Jan 3',
			at: 'Contemporary'
		});
		// Still a link, for a new tab or before the panel's code is here.
		expect(mine.href).toBe('/admin');
		expect(homeNeedRows([open], '/admin', () => false).rows[0].fill).toBeUndefined();
		expect(homeNeedRows([open], '/admin').rows[0].fill).toBeUndefined();
	});

	it('leaves someone’s offer, a running ask and a row with no place to the queue', () => {
		const gap = { decide: 'gap', gap: '2027-01-03:contSound', date: '2027-01-03' };
		for (const over of [
			{ ...gap, key: 'offers' },
			{ ...gap, key: 'inturn' },
			{ ...gap, key: 'cant', gap: undefined, decide: null },
			{ ...gap, key: 'open', gap: '2027-01-03:notAJob' }
		])
			expect(
				homeNeedRows([row(1, over as Partial<Row>)], '/admin', () => true).rows[0].fill
			).toBeUndefined();
	});

	it('opens the Services list for the one row about later Sundays', () => {
		const later = row(1, { id: 'open:later', key: 'open', href: '/admin#later' });
		expect(homeNeedRows([later], '/admin').rows[0].href).toBe('/my/schedule');
	});

	it('is empty, not failed, when nothing waits', () => {
		expect(homeNeedRows([], '/admin')).toEqual({ rows: [], total: 0 });
	});
});
