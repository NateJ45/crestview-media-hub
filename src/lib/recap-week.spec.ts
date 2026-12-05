import { describe, expect, it } from 'vitest';
import type { Headline } from './report.js';
import { weekStrip } from './recap-week.js';

const head = (key: Headline['key'], value: string, change = ''): Headline => ({
	key,
	label: key,
	value,
	number: 1,
	change,
	hint: ''
});
const heads = [
	head('rate', '90%', 'up 2 points since Nov 1'),
	head('open', '3'),
	head('onRota', '20'),
	head('trained', '18'),
	head('signedIn', '9')
];

describe('weekStrip', () => {
	it('takes three numbers and no more', () => {
		const s = weekStrip(heads, { solo: [], heavy: [], unfilled: [] });
		expect(s.numbers.map((n) => n.key)).toEqual(['rate', 'open', 'trained']);
		expect(s.numbers[0].change).toContain('up 2 points');
		expect(s.items).toEqual([]);
		expect(s.total).toBe(0);
	});
	it('shows the first three items, never a name', () => {
		const s = weekStrip(heads, {
			solo: [{ job: 'sound', solo: 2, under: true }],
			heavy: [
				{ name: 'Sam Example', month: '2026-12', count: 3, asked: null, beyondAsked: false },
				{ name: 'Pat Example', month: '2026-12', count: 4, asked: 2, beyondAsked: true }
			],
			unfilled: [{ date: '2026-12-13', job: 'Sound', service: '9:30', why: 'Nobody trained' }]
		} as never);
		expect(s.items).toHaveLength(3);
		expect(s.total).toBe(4);
		expect(JSON.stringify(s)).not.toMatch(/Sam|Pat/);
		expect(s.items[1].title).toBe('Someone is down for 3 in December');
	});
	it('counts people with the same month, number and reason on one row', () => {
		const same = { month: '2026-12', count: 3, asked: 2, beyondAsked: true };
		const s = weekStrip(heads, {
			solo: [],
			heavy: [
				{ name: 'Sam Example', ...same },
				{ name: 'Pat Example', ...same },
				{ name: 'Jordan Example', ...same, beyondAsked: false }
			],
			unfilled: []
		} as never);
		expect(s.items.map((i) => i.title)).toEqual([
			'2 people are down for 3 in December',
			'Someone is down for 3 in December'
		]);
		expect(s.total).toBe(2);
		expect(JSON.stringify(s)).not.toMatch(/Sam|Pat|Jordan/);
	});
});
