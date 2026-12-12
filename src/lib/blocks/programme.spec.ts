import { describe, expect, it } from 'vitest';
import { lineupHref, orderLines } from './programme';
import { validatePageMeta } from './validate';
import type { OrderRow, PageMeta } from './types';

const rows: OrderRow[] = [
	{ when: 'Midweek', title: 'Rehearsal', text: 'a' },
	{ when: '', service: 'first', title: 'Early', text: 'b' },
	{ when: '', service: 'second', title: 'Late', text: 'c' }
];

describe('the running order', () => {
	it('takes a service row time and room from the rota, earlier service first whatever the order given', () => {
		const out = orderLines(rows, [
			{ name: 'Traditional', time: '11:00', room: 'Main' },
			{ name: 'Contemporary', time: '9:00', room: 'Middle' }
		]);
		expect(out.map((l) => [l.when, l.room])).toEqual([
			['Midweek', ''],
			['Sunday 9:00', 'Middle'],
			['Sunday 11:00', 'Main']
		]);
	});

	it('leaves out a row whose service is not on the rota instead of showing a typed time', () => {
		const out = orderLines(rows, [{ name: 'Only', time: '10:00' }]);
		expect(out.map((l) => l.title)).toEqual(['Rehearsal', 'Early']);
	});
});

describe('line-up links', () => {
	it('open the form with the Worship team and the choice picked', () => {
		expect(lineupHref('/try', 'choir')).toBe('/try?team=worship&job=choir');
	});
});

describe('stored pages', () => {
	const page = (extra: object): PageMeta =>
		({
			seo: { title: 'T', description: 'D', image: null },
			blocks: [
				{
					id: 'ways',
					type: 'lineups',
					title: 'T',
					lede: '',
					items: [
						{
							title: 'Band',
							kicker: 'k',
							text: '',
							parts: [{ name: 'Keys', text: '', ...extra }],
							job: 'band',
							cta: 'Go'
						}
					]
				}
			]
		}) as unknown as PageMeta;
	it('accepts line-ups with and without the optional fields, and refuses an unknown choice', () => {
		expect(validatePageMeta(page({})).ok).toBe(true);
		expect(validatePageMeta(page({ wanted: 'wanted' })).ok).toBe(true);
		expect(validatePageMeta(page({ wanted: 'yes' })).ok).toBe(false);
	});
});
