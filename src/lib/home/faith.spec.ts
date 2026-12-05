// The faith module: drawn only with something to say, never during a live run, in everyone's order.
import { describe, expect, it } from 'vitest';
import { devotionsLine } from '../server/faith-hooks';
import { NO_PREFS, type FaithHome } from '../faith/view';
import { defOf } from './registry';
import { ORDERS } from './persona';
import type { HomeInput } from './types';

const faith: FaithHome = {
	today: '2026-12-06',
	year: { label: 'Second Sunday of Advent', season: 'advent', feast: null, key: 'advent-2' },
	prefs: NO_PREFS,
	devotional: { morning: { ref: 'Psalm 1:1', text: 'Placeholder.' }, evening: null },
	sunday: null,
	plan: null,
	catechism: { n: 1, q: 'Placeholder?', a: 'Placeholder.', proofs: [] },
	heidelberg: null,
	creed: null,
	prayer: null,
	office: null,
	hour: 'noonday',
	reformation: false
};

const input = (over: Partial<HomeInput['data']>): HomeInput =>
	({
		person: { rota: 'Sam', roles: [], teams: [] },
		now: new Date('2026-12-06T15:00:00Z'),
		data: { live: false, faith, ...over } as HomeInput['data']
	}) as HomeInput;

describe('the faith module', () => {
	it('draws with texts, with the church hour for the card', () => {
		const v = defOf('faith')!.build(input({}), 'av');
		expect(v?.kind).toBe('faith');
		expect(v && 'hour' in v ? v.hour : -1).toBe(10);
	});

	it('is silent with no texts and during a live run', () => {
		const empty: FaithHome = {
			...faith,
			devotional: { morning: null, evening: null },
			catechism: null
		};
		expect(defOf('faith')!.build(input({ faith: empty }), 'av')).toBeNull();
		expect(defOf('faith')!.build(input({ faith: null }), 'av')).toBeNull();
		expect(defOf('faith')!.build(input({ live: true }), 'av')).toBeNull();
	});

	it('sits in every persona’s order, after New since where there is one', () => {
		for (const ids of Object.values(ORDERS)) expect(ids).toContain('faith');
		expect(ORDERS.av.indexOf('faith')).toBe(ORDERS.av.indexOf('new-since') + 1);
	});

	it('composes a #devotions line with no Scripture words and no person', () => {
		const line = devotionsLine(faith)!;
		expect(line.room).toBe('devotions');
		expect(line.text).toContain('Shorter Catechism, question 1');
		expect(
			devotionsLine({ ...faith, devotional: { morning: null, evening: null }, catechism: null })
		).toBeNull();
	});
});
