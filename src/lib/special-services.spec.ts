import { describe, expect, it } from 'vitest';
import { SPECIAL_DAYS, easter, parseTimes, planSpecials } from './special-services';

const line = (name: string, when = name, times = '') => ({ name, when, times });

describe('the named days', () => {
	it('works Easter out for known years', () => {
		expect([2024, 2025, 2026, 2027, 2028, 2038].map(easter)).toEqual([
			'2024-03-31',
			'2025-04-20',
			'2026-04-05',
			'2027-03-28',
			'2028-04-16',
			'2038-04-25'
		]);
	});

	it('counts the other days from Easter or the calendar', () => {
		const in2027 = Object.fromEntries(Object.entries(SPECIAL_DAYS).map(([k, f]) => [k, f(2027)]));
		expect(in2027).toEqual({
			'Ash Wednesday': '2027-02-10',
			'Maundy Thursday': '2027-03-25',
			'Good Friday': '2027-03-26',
			'Ascension Day': '2027-05-06',
			'Thanksgiving Day': '2027-11-25',
			'Christmas Eve': '2027-12-24',
			'Christmas Day': '2027-12-25'
		});
	});

	it('reads times as typed and reports what is not one', () => {
		expect(parseTimes('3pm, 5:00 p.m., 3:00 PM, evening')).toEqual({
			times: ['3:00 pm', '5:00 pm'],
			bad: ['evening']
		});
		expect(parseTimes('')).toEqual({ times: [], bad: [] });
	});
});

describe('planning the Schedule rows', () => {
	it('adds each special from today to the end date, with the room it is held in', () => {
		const plan = planSpecials(
			[line('Christmas Eve', 'Christmas Eve', '3pm, 5pm'), line('Maundy Thursday')],
			[],
			'2026-12-08',
			'2027-12-31'
		);
		expect(plan.add).toEqual([
			{ date: '2026-12-24', note: 'Christmas Eve, 3:00 pm', service: 0 },
			{ date: '2026-12-24', note: 'Christmas Eve, 5:00 pm', service: 0 },
			{ date: '2027-12-24', note: 'Christmas Eve, 3:00 pm', service: 0 },
			{ date: '2027-12-24', note: 'Christmas Eve, 5:00 pm', service: 0 },
			{ date: '2027-03-25', note: 'Maundy Thursday, time to be confirmed', service: 1 }
		]);
		expect(plan.fill).toEqual([]);
		expect(plan.problems).toEqual([]);
	});

	it('fills a "time to be confirmed" row and never changes a row that has a time', () => {
		const rows = [
			{ date: '2026-12-24', note: 'christmas eve, time to be confirmed' },
			{ date: '2027-03-25', note: 'Maundy Thursday, 6:00 pm' }
		];
		const plan = planSpecials(
			[
				line('Christmas Eve', 'Christmas Eve', '5pm'),
				line('Maundy Thursday', 'Maundy Thursday', '6pm')
			],
			rows,
			'2026-12-08',
			'2027-03-31'
		);
		expect(plan).toEqual({
			add: [],
			fill: [{ index: 0, note: 'Christmas Eve, 5:00 pm' }],
			problems: []
		});
	});

	it('leaves a row alone when the table has no time yet', () => {
		const rows = [{ date: '2026-12-24', note: 'Christmas Eve, 5:00 pm' }];
		const plan = planSpecials([line('Christmas Eve')], rows, '2026-12-08', '2026-12-31');
		expect(plan).toEqual({ add: [], fill: [], problems: [] });
	});

	it('asks for a time when the day is a Sunday, and for a day it knows', () => {
		const plan = planSpecials(
			[line('Christmas Eve'), line('Picnic', 'Someday'), line('', '')],
			[],
			'2028-12-01',
			'2028-12-31'
		);
		expect(plan.add).toEqual([]);
		expect(plan.problems).toEqual([
			'Christmas Eve 2028-12-24 is on a Sunday: add its time first.',
			'"Picnic": pick a day from the When list.'
		]);
	});
});
