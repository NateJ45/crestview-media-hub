import { describe, expect, it } from 'vitest';
import { awayItems, daysOf, isDay, leftOf, lengthOf, plusDays, runsOf } from './away-days.js';
import type { AwayRow } from './away-dates.js';
import { awayForward } from './old-addresses.js';

const row = (over: Partial<AwayRow>): AwayRow =>
	({
		id: 1,
		person: 'Pat',
		kind: 'date',
		from: '2027-01-10',
		to: '2027-01-10',
		week: null,
		sheet: 'sent',
		...over
	}) as AwayRow;

describe('days', () => {
	it('reads a real day and turns away the rest', () => {
		expect(isDay('2027-02-28')).toBe(true);
		for (const v of ['2027-02-30', '2027-1-1', '', 'x']) expect(isDay(v)).toBe(false);
	});

	it('puts neighbours together, across a year end', () => {
		expect(runsOf(['2027-01-01', '2026-12-31', '2027-01-05'])).toEqual([
			{ from: '2026-12-31', to: '2027-01-01' },
			{ from: '2027-01-05', to: '2027-01-05' }
		]);
		const s = { from: '2026-12-30', to: '2027-01-02' };
		expect(lengthOf(s)).toBe(4);
		expect(daysOf(s)).toHaveLength(4);
		expect(plusDays('2026-12-31', 1)).toBe('2027-01-01');
	});
});

describe('what is left of a stretch', () => {
	const stretch = { kind: 'range', from: '2027-01-01', to: '2027-01-10', week: null } as const;
	it('splits round a day in the middle and shortens at the ends', () => {
		expect(leftOf(stretch, new Set(['2027-01-05']))).toEqual([
			{ from: '2027-01-01', to: '2027-01-04' },
			{ from: '2027-01-06', to: '2027-01-10' }
		]);
		expect(leftOf(stretch, new Set(['2027-01-01']))).toEqual([
			{ from: '2027-01-02', to: '2027-01-10' }
		]);
	});
	it('leaves nothing when every day is gone', () => {
		expect(leftOf(stretch, new Set(daysOf(stretch)))).toEqual([]);
	});
	it('keeps the other Sundays of a pattern, and no empty ends', () => {
		const nth = { kind: 'nth', from: '2027-01-01', to: '2027-02-28', week: 1 } as const;
		expect(leftOf(nth, new Set(['2027-01-03']))).toEqual([
			{ from: '2027-01-04', to: '2027-02-28' }
		]);
	});
});

describe('the list', () => {
	const today = '2027-01-01';
	it('joins days that touch with the same reason, and keeps a different reason apart', () => {
		const rows = [
			row({ id: 1 }),
			row({ id: 2, from: '2027-01-11', to: '2027-01-11' }),
			row({ id: 3, from: '2027-01-12', to: '2027-01-12' })
		];
		const items = awayItems(rows, new Map([[3, { words: 'Away', leaders: false }]]), today);
		expect(items.map((i) => [i.days.length, i.reason])).toEqual([
			[2, ''],
			[1, 'Away']
		]);
	});
	it('leaves out wishes and days gone, and counts from today', () => {
		const items = awayItems(
			[
				row({ id: 1, kind: 'nth', from: null, to: null, week: 2 }),
				row({ id: 2, from: '2026-12-01', to: '2026-12-02', kind: 'range' }),
				row({ id: 3, from: '2026-12-30', to: '2027-01-02', kind: 'range' })
			],
			new Map(),
			today
		);
		expect(items.map((i) => i.days)).toEqual([['2027-01-01', '2027-01-02']]);
	});
	it('says when the rota has not taken it yet, and shows a day only the rota marks', () => {
		const items = awayItems([row({ sheet: 'refused' })], new Map(), today, ['2027-01-24']);
		expect(items.map((i) => i.waiting)).toEqual([true, false]);
	});
});

describe('the old away page', () => {
	it('goes to the month, and "How often" to the check-in', () => {
		expect(awayForward('')).toBe('/my#away');
		expect(awayForward('?view=often')).toBe('/my/check-in');
		expect(awayForward('?/days')).toBe('/my#away');
	});
});
