// "The service day that matters now", with a fixed clock and placeholder rows only.
import { describe, expect, it } from 'vitest';
import type { Setup, Slots } from '#lib/rota-types.js';
import { currentServiceDay, serviceDayFor, servicesOn } from './service-day';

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
// November is EST (UTC-5): 11:00 at church is 16:00Z; 11:00 + 75 min = 12:15 = 17:15Z.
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

describe('currentServiceDay', () => {
	it('stays on today until the last service has ended, then moves to tomorrow', () => {
		const services = servicesOn(rows, setup, SUN);
		expect(currentServiceDay(at('13:00'), services)).toBe(SUN);
		expect(currentServiceDay(at('17:14'), services)).toBe(SUN);
		expect(currentServiceDay(at('17:15'), services)).toBe('2026-11-23');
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
		// 9:30 + 75 min = 10:45 = 15:45Z: Sam (9:30 only) is done, the day is not.
		expect(serviceDayFor(SUN, at('15:50'), rows, setup, 'Sam')).toBe('2026-11-23');
		expect(serviceDayFor(SUN, at('15:50'), rows, setup)).toBe(SUN);
		expect(serviceDayFor(SUN, at('17:30'), rows, setup)).toBe('2026-11-23');
	});
	it('leaves a today that is not the clock’s date alone', () => {
		expect(serviceDayFor('2026-03-10', at('17:30'), rows, setup)).toBe('2026-03-10');
	});
});
