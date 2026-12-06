// The faith module: drawn only with something to say, never during a live run, in everyone's order.
import { describe, expect, it } from 'vitest';
import { devotionsLine } from '../server/faith-hooks';
import { NO_PREFS, type FaithHome } from '../faith/view';
import { defOf } from './registry';
import { HIDDEN_ON_DAY, LIVE_MODULES, ORDERS } from './persona';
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

	it('sits in every persona’s order, last but for help and Get set up; Pray now is shelved', () => {
		for (const ids of Object.values(ORDERS)) {
			expect(ids).toContain('faith');
			expect(ids).not.toContain('pray');
			const rest = ids.filter((id) => id !== 'faith' && id !== 'help' && id !== 'set-up');
			for (const id of rest) expect(ids.indexOf(id)).toBeLessThan(ids.indexOf('faith'));
		}
	});

	it('composes a #devotions line with no Scripture words and no person, deep linked', () => {
		const line = devotionsLine(faith)!;
		expect(line.room).toBe('devotions');
		expect(line.text).toContain('Shorter Catechism, question 1');
		expect(line.href).toBe('/my/faith#morning');
		expect(line.text).not.toContain('/my/office');
		expect(devotionsLine(faith, true)!.text).toContain('/my/office?office=morning');
		expect(devotionsLine({ ...faith, devotional: { morning: null, evening: null } })!.href).toBe(
			'/my/faith#catechism'
		);
		expect(
			devotionsLine({ ...faith, devotional: { morning: null, evening: null }, catechism: null })
		).toBeNull();
	});
});

describe('the Pray now module', () => {
	const on: FaithHome = {
		...faith,
		prefs: { ...NO_PREFS, office: true },
		office: { id: 'morning', name: 'Morning Prayer' }
	};

	it('is silent unless the Daily Office is turned on and on file', () => {
		expect(defOf('pray')!.build(input({}), 'av')).toBeNull();
		expect(defOf('pray')!.build(input({ faith: null }), 'av')).toBeNull();
	});

	it('shows the office the church clock is in, its scene, season and one reading line', () => {
		const v = defOf('pray')!.build(input({ faith: on }), 'av');
		expect(v?.kind).toBe('pray');
		if (v?.kind !== 'pray') return;
		// 15:00Z on 6 December is 10 a.m. at the church: Morning Prayer, Advent art.
		expect(v.pray.office).toBe('morning');
		expect(v.pray.href).toBe('/my/office?office=morning');
		expect(v.pray.scene).toBe('morning-advent');
		expect(v.pray.seasonWord).toBe('Advent');
		expect(v.pray.reading).toEqual({
			words: 'Morning with Spurgeon, Psalm 1:1',
			href: '/my/faith#morning'
		});
	});

	it('reads M’Cheyne for someone on his plan', () => {
		const plan = { ...on, plan: [{ ref: 'Genesis 1', cached: null }] };
		const v = defOf('pray')!.build(input({ faith: plan }), 'av');
		expect(v?.kind === 'pray' && v.pray.reading?.href).toBe('/my/faith#plan');
	});

	it('folds away during a live run and on a duty morning', () => {
		expect(defOf('pray')!.build(input({ faith: on, live: true }), 'av')).toBeNull();
		expect(HIDDEN_ON_DAY).toContain('pray');
		expect(LIVE_MODULES).not.toContain('pray');
	});
});
