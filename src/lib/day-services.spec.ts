import { describe, expect, it } from 'vitest';
import { dayQueue } from './admin-queue.js';
import { currentService, dayOver, dayServices, hasStarted } from './day-services.js';
import { specialName } from '#lib/service-words.js';
import { churchTimeToUtc, serviceMinutes } from './service-status.js';
import type { Setup } from './rota-types.js';

const setup = {
	services: [
		{ name: 'Traditional', before: '11:00', after: '10:30' },
		{ name: 'Contemporary', before: '9:30', after: '9:00' }
	],
	swapDate: ''
} as unknown as Setup;

/** A moment on the church's clock. */
const at = (date: string, time: string) => churchTimeToUtc(date, time)!;
const SUNDAY = '2026-12-13';
const FRIDAY = '2026-12-11';

const regular = [{ date: SUNDAY, special: false, note: '' }];
const special = [{ date: FRIDAY, special: true, note: 'Late carol service, 10:30 pm' }];

describe('the services on a day', () => {
	it('lists a Sunday earliest first', () => {
		expect(dayServices(regular, setup).map((s) => [s.name, s.time])).toEqual([
			['Contemporary', '9:30'],
			['Traditional', '11:00']
		]);
	});

	it('names a special service by its note, with the time from the note', () => {
		expect(dayServices(special, setup)).toEqual([
			{ name: 'Late carol service', time: '10:30 pm', special: true }
		]);
		expect(specialName('Ash Wednesday, time to be confirmed')).toBe('Ash Wednesday');
		expect(
			dayServices([{ date: FRIDAY, special: true, note: 'Concert' }], setup)[0].time
		).toBeNull();
	});

	it('reads am and pm, and keeps the Sheet clock as it was', () => {
		expect(serviceMinutes('10:30 pm')).toBe(22 * 60 + 30);
		expect(serviceMinutes('12:00 am')).toBe(0);
		expect(serviceMinutes('9:30')).toBe(9 * 60 + 30);
		expect(serviceMinutes('6:30')).toBe(18 * 60 + 30);
	});

	it('is started from the start time until the live window ends, on the day only', () => {
		expect(hasStarted(at(FRIDAY, '22:29'), FRIDAY, '10:30 pm')).toBe(false);
		expect(hasStarted(at(FRIDAY, '22:30'), FRIDAY, '10:30 pm')).toBe(true);
		expect(hasStarted(at(FRIDAY, '23:44'), FRIDAY, '10:30 pm')).toBe(true);
		expect(hasStarted(at(FRIDAY, '23:45'), FRIDAY, '10:30 pm')).toBe(false);
		expect(hasStarted(at(SUNDAY, '22:30'), FRIDAY, '10:30 pm')).toBe(false);
		expect(hasStarted(at(FRIDAY, '22:30'), FRIDAY, null)).toBe(false);
	});

	it('is over after the last window, and picks the service that is on or next', () => {
		const list = dayServices(regular, setup);
		expect(dayOver(at(SUNDAY, '12:14'), SUNDAY, list)).toBe(false);
		expect(dayOver(at(SUNDAY, '12:15'), SUNDAY, list)).toBe(true);
		expect(dayOver(at(SUNDAY, '23:00'), SUNDAY, [{ time: null }])).toBe(false);
		expect(currentService(at(SUNDAY, '08:00'), list)?.name).toBe('Contemporary');
		expect(currentService(at(SUNDAY, '10:50'), list)?.name).toBe('Traditional');
		expect(currentService(at(SUNDAY, '14:00'), list)?.name).toBe('Traditional');
	});
});

describe('Needs you on a service day', () => {
	const rows = [
		{ id: 'fault', when: 'today' as const },
		{ id: 'gap-today', when: 'sunday' as const, date: SUNDAY },
		{ id: 'gap-later', when: 'sunday' as const, date: '2026-12-20' },
		{ id: 'training', when: 'later' as const }
	];

	it('keeps today and folds the rest, losing nothing', () => {
		const { today, later } = dayQueue(rows, SUNDAY);
		expect(today.map((r) => r.id)).toEqual(['fault', 'gap-today']);
		expect(today.every((r) => r.when === 'today')).toBe(true);
		expect(later.map((r) => r.id)).toEqual(['gap-later', 'training']);
		expect(today.length + later.length).toBe(rows.length);
	});
});
