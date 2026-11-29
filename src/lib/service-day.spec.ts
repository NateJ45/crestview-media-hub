// "The service day that matters now", with a fixed clock and placeholder rows only.
import { describe, expect, it } from 'vitest';
import type { Setup, Slots } from '#lib/rota-types.js';
import {
	currentServiceDay,
	finishedToday,
	rowState,
	serviceDayFor,
	serviceState,
	servicesOn
} from './service-day';

const empty: Slots = {
	tradStream: '',
	tradSound: '',
	tradPro: '',
	tradCamera: '',
	contSound: '',
	contPro: ''
};
const setup: Setup = {
	services: [
		{ name: 'Contemporary', short: 'C', before: '9:30', after: '9:30' },
		{ name: 'Traditional', short: 'T', before: '11:00', after: '11:00' }
	],
	swapDate: null,
	coordinators: '',
	specials: []
};
const SUN = '2026-11-22';
const rows = [
	{ date: SUN, special: false, slots: { ...empty, contSound: 'Sam', tradSound: 'Pat' } },
	{ date: '2026-11-29', special: false, slots: { ...empty } }
];
// November is EST (UTC-5): 11:00 at church is 16:00Z; 75 min live and 30 min pack down end
// at 12:45 = 17:45Z. 9:30 starts 14:30Z and is packed down at 11:15 = 16:15Z.
const at = (utc: string) => new Date(`${SUN}T${utc}:00Z`);

describe('servicesOn', () => {
	it('lists both services of a regular row, or only the person’s', () => {
		expect(servicesOn(rows, setup, SUN)).toEqual([
			{ name: 'Contemporary', time: '9:30' },
			{ name: 'Traditional', time: '11:00' }
		]);
		expect(servicesOn(rows, setup, SUN, 'Sam')).toEqual([{ name: 'Contemporary', time: '9:30' }]);
		expect(servicesOn(rows, setup, SUN, 'Jordan')).toEqual([]);
	});
	it('gives a special row no times', () => {
		expect(servicesOn([{ ...rows[0], special: true }], setup, SUN)).toEqual([]);
	});
});

describe('serviceState', () => {
	const services = servicesOn(rows, setup, SUN);
	it('is upcoming, then on, then over after the last pack down', () => {
		expect(serviceState(at('14:29'), SUN, services)).toBe('upcoming');
		expect(serviceState(at('14:30'), SUN, services)).toBe('on');
		expect(serviceState(at('17:44'), SUN, services)).toBe('on');
		expect(serviceState(at('17:45'), SUN, services)).toBe('over');
	});
	it('treats other dates by the calendar and an untimed day as over at midnight only', () => {
		expect(serviceState(at('12:00'), '2026-11-15', services)).toBe('over');
		expect(serviceState(at('23:00'), '2026-11-29', services)).toBe('upcoming');
		expect(serviceState(at('23:00'), SUN, [])).toBe('upcoming');
		// 04:30Z on the 23rd is still 11:30 pm on the 22nd at church.
		expect(serviceState(new Date('2026-11-23T04:30:00Z'), SUN, [])).toBe('upcoming');
		expect(serviceState(new Date('2026-11-23T05:30:00Z'), SUN, [])).toBe('over');
	});
	it('goes by the person’s own service on a row, and all of them when they have none', () => {
		expect(rowState(at('16:15'), rows[0], setup, 'Sam')).toBe('over');
		expect(rowState(at('16:15'), rows[0], setup, 'Pat')).toBe('on');
		expect(rowState(at('16:15'), rows[0], setup, 'Jordan')).toBe('on');
		expect(finishedToday(at('18:00'), rows[0], setup)).toBe(true);
		// Not today by the clock: left to the date filter of whoever asks.
		expect(finishedToday(new Date('2026-12-30T18:00:00Z'), rows[0], setup)).toBe(false);
	});
});

describe('currentServiceDay', () => {
	it('stays on today until the last service has ended, then moves to tomorrow', () => {
		const services = servicesOn(rows, setup, SUN);
		expect(currentServiceDay(at('13:00'), services)).toBe(SUN);
		expect(currentServiceDay(at('17:44'), services)).toBe(SUN);
		expect(currentServiceDay(at('17:45'), services)).toBe('2026-11-23');
	});
	it('stays on today on a day with no timed services', () => {
		expect(currentServiceDay(at('23:00'), [])).toBe(SUN);
	});
	it('uses the church clock, not UTC', () => {
		// 03:00Z on the 23rd is still 10pm on the 22nd at church.
		const services = servicesOn(rows, setup, SUN);
		expect(currentServiceDay(new Date('2026-11-23T03:00:00Z'), services)).toBe('2026-11-23');
		expect(currentServiceDay(new Date('2026-11-22T04:00:00Z'), [])).toBe('2026-11-21');
	});
});

describe('serviceDayFor', () => {
	it('moves on per person once their own services are over', () => {
		// 9:30 + 75 live + 30 pack = 11:15 = 16:15Z: Sam (9:30 only) is done, the day is not.
		expect(serviceDayFor(SUN, at('16:20'), rows, setup, 'Sam')).toBe('2026-11-23');
		expect(serviceDayFor(SUN, at('16:20'), rows, setup)).toBe(SUN);
		expect(serviceDayFor(SUN, at('17:50'), rows, setup)).toBe('2026-11-23');
	});
	it('leaves a today that is not the clock’s date alone', () => {
		expect(serviceDayFor('2026-03-10', at('17:50'), rows, setup)).toBe('2026-03-10');
	});
});
