// "Your year": served, ahead, away and the pace line, from placeholder rows only.
import { describe, expect, it } from 'vitest';
import type { Service, Slots } from '#lib/rota-types.js';
import { myYear, paceLine, parseMax, withTodayServed } from './my-year';

const empty: Slots = {
	tradStream: '',
	tradSound: '',
	tradPro: '',
	tradCamera: '',
	contSound: '',
	contPro: ''
};

function row(date: string, over: Partial<Slots> = {}, extra: Partial<Service> = {}) {
	return {
		date,
		special: false,
		slots: { ...empty, ...over },
		away: [] as string[],
		...extra
	};
}

const TODAY = '2026-03-10';

describe('myYear', () => {
	it('counts served before today and ahead from today, one per day', () => {
		const y = myYear(
			[
				row('2026-03-01', { tradSound: 'Sam', contSound: 'Sam' }), // two jobs, one day
				row('2026-03-08', { tradPro: 'Pat' }),
				row('2026-03-15', { tradCamera: 'Sam' }),
				row('2026-03-22', { contPro: 'Sam' })
			],
			'Sam',
			TODAY
		);
		expect(y.days.map((d) => d.state)).toEqual(['served', 'off', 'ahead', 'ahead']);
		expect(y.served).toBe(1);
		expect(y.ahead).toBe(2);
	});

	it('counts today as ahead', () => {
		const y = myYear([row(TODAY, { tradSound: 'Sam' })], 'Sam', TODAY);
		expect(y.days[0].state).toBe('ahead');
	});

	it('counts a special service you are on, and none you are not', () => {
		const y = myYear(
			[
				row('2026-12-24', { tradSound: 'Sam' }, { special: true }),
				row('2026-12-31', { tradSound: 'Pat' }, { special: true })
			],
			'Sam',
			TODAY
		);
		expect(y.days).toEqual([{ date: '2026-12-24', state: 'ahead', job: 'sound' }]);
		expect(y.ahead).toBe(1);
	});

	it('leaves out other years, standby and learning', () => {
		const y = myYear(
			[
				row('2025-12-28', { tradSound: 'Sam' }),
				row('2027-01-03', { tradSound: 'Sam' }),
				row('2026-04-05', {}, { standby: 'Sam', learning: 'Sam' })
			],
			'Sam',
			TODAY
		);
		expect(y.days).toEqual([{ date: '2026-04-05', state: 'off' }]);
		expect(y.served + y.ahead).toBe(0);
	});

	it('shows away on days with no job, and a job wins over away', () => {
		const y = myYear(
			[
				row('2026-04-05', {}, { away: ['Sam'] }),
				row('2026-04-12', { tradSound: 'Sam' }, { away: ['Sam'] })
			],
			'Sam',
			TODAY
		);
		expect(y.days.map((d) => d.state)).toEqual(['away', 'ahead']);
	});

	it('never treats "not needed" or an empty name as a job', () => {
		const y = myYear([row('2026-04-05', { tradCamera: '—' })], '—', TODAY);
		expect(y.days[0].state).toBe('off');
		expect(myYear([row('2026-04-05')], '', TODAY).days[0].state).toBe('off');
	});

	it('names the job of a served day, the first of two on one day', () => {
		const y = myYear([row('2026-03-01', { tradPro: 'Sam', tradSound: 'Sam' })], 'Sam', TODAY);
		expect(y.days).toEqual([{ date: '2026-03-01', state: 'served', job: 'sound' }]);
	});

	it('merges rows on the same date', () => {
		const y = myYear(
			[row('2026-04-05', { tradSound: 'Pat' }), row('2026-04-05', { contSound: 'Sam' })],
			'Sam',
			TODAY
		);
		expect(y.days).toEqual([{ date: '2026-04-05', state: 'ahead', job: 'sound' }]);
	});
});

describe('pace', () => {
	const rows = [
		row('2026-02-01', { tradSound: 'Sam' }),
		row('2026-02-08', { tradSound: 'Sam' }),
		row('2026-02-15', { tradSound: 'Sam' }), // February is over but past: not mentioned
		row('2026-03-01', { tradSound: 'Sam' }),
		row('2026-03-15', { tradSound: 'Sam' }),
		row('2026-03-22', { tradSound: 'Sam' }),
		row('2026-04-05', { tradSound: 'Sam' })
	];

	it('names this month and later months over the person own number', () => {
		const y = myYear(rows, 'Sam', TODAY, '2');
		expect(y.over).toEqual([{ month: '2026-03', name: 'March', count: 3 }]);
		expect(paceLine(y)).toEqual({
			text: "You asked for up to 2 a month. You're down for 3 in March.",
			over: true
		});
	});

	it('joins several months', () => {
		const y = myYear(rows, 'Sam', TODAY, '1');
		expect(paceLine(y)?.text).toBe("You asked for up to 1 a month. You're down for 3 in March.");
		const more = myYear(
			[...rows, row('2026-04-12', { tradSound: 'Sam' }), row('2026-05-03', { tradSound: 'Sam' })],
			'Sam',
			TODAY,
			'1'
		);
		expect(paceLine(more)?.text).toBe(
			"You asked for up to 1 a month. You're down for 3 in March and 2 in April."
		);
	});

	it('says it fits, or says nothing without a number', () => {
		expect(paceLine(myYear(rows, 'Sam', TODAY, '4'))).toEqual({
			text: 'You asked for up to 4 a month. Your Sundays ahead fit that.',
			over: false
		});
		expect(paceLine(myYear(rows, 'Sam', TODAY, ''))).toBeNull();
		expect(paceLine(myYear(rows, 'Sam', TODAY, 'As often as you like'))).toBeNull();
	});

	it('reads the Roster number', () => {
		expect(parseMax('3')).toBe(3);
		expect(parseMax('2 a month')).toBe(2);
		expect(parseMax('0')).toBeNull();
		expect(parseMax(undefined)).toBeNull();
	});
});

describe('withTodayServed', () => {
	it('counts today as served once the services are over, and only today', () => {
		const rows = [
			row('2026-03-01', { tradSound: 'Sam' }),
			row(TODAY, { contPro: 'Sam' }),
			row('2026-03-22', { tradSound: 'Sam' })
		];
		const y = myYear(rows, 'Sam', TODAY);
		expect([y.served, y.ahead]).toEqual([1, 2]);
		const after = withTodayServed(y, TODAY);
		expect([after.served, after.ahead]).toEqual([2, 1]);
		expect(after.days.map((d) => d.state)).toEqual(['served', 'served', 'ahead']);
	});

	it('leaves a day you are not on alone', () => {
		const y = myYear([row(TODAY, { contPro: 'Pat' })], 'Sam', TODAY);
		expect(withTodayServed(y, TODAY)).toBe(y);
	});
});
