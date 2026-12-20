// Services in time order: before and after the swap, with a service added, and with no times.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CATALOG, setCatalog, type ServiceType } from './catalog';
import type { SlotKey, Slots } from './rota-types';
import {
	byDayThenService,
	byServiceTime,
	inTimeOrder,
	orderedServiceIds,
	type FirstTimes
} from './service-sort';
import { allSlots, bySlot, servicesOn, serviceSlots } from './slots';
import { jobsOf } from './team';

const BEFORE = '2026-11-22';
const AFTER = '2026-12-20';
const firstTimes: FirstTimes = {
	swapDate: '2026-11-29',
	services: [
		{ name: 'Traditional', before: '9:30', after: '11:00' },
		{ name: 'Contemporary', before: '11:00', after: '9:00' }
	]
};
const added = (key: string, name: string, time: string): ServiceType => ({
	...DEFAULT_CATALOG.types[0],
	key,
	name,
	time
});
const EVENING = added('svc0000a1', 'Evening', '5:00');
const EARLY = added('svc0000b2', 'Early', '8:00');
const use = (types: ServiceType[] = [], times: FirstTimes | null = firstTimes) =>
	setCatalog({
		...DEFAULT_CATALOG,
		types: [...DEFAULT_CATALOG.types, ...types],
		firstTimes: times
	});

beforeEach(() => use());
afterEach(() => setCatalog(null));

describe('the order services are read in', () => {
	it('goes by the start time of the date: Traditional first before the swap, Contemporary after', () => {
		expect(inTimeOrder(['Contemporary', 'Traditional'], BEFORE)).toEqual([
			'Traditional',
			'Contemporary'
		]);
		expect(inTimeOrder(['Traditional', 'Contemporary'], '2026-11-29')).toEqual([
			'Contemporary',
			'Traditional'
		]);
		expect(inTimeOrder(['Traditional', 'Contemporary'], AFTER)).toEqual([
			'Contemporary',
			'Traditional'
		]);
	});

	it('puts an added service at its own time, an afternoon one last', () => {
		use([EVENING, EARLY]);
		expect(orderedServiceIds(false, AFTER)).toEqual([
			'svc0000b2',
			'Contemporary',
			'Traditional',
			'svc0000a1'
		]);
		expect(orderedServiceIds(false, BEFORE)).toEqual([
			'svc0000b2',
			'Traditional',
			'Contemporary',
			'svc0000a1'
		]);
	});

	it('knows a time changed for one date only', () => {
		setCatalog({
			...DEFAULT_CATALOG,
			firstTimes,
			dated: [{ type: 'cont', date: AFTER, field: 'time', value: '12:30', version: 1 } as never]
		});
		expect(inTimeOrder(['Contemporary', 'Traditional'], AFTER)[0]).toBe('Traditional');
		expect(inTimeOrder(['Contemporary', 'Traditional'], '2026-12-27')[0]).toBe('Contemporary');
	});

	it('with no times known: Contemporary, Traditional, then the added ones', () => {
		use([{ ...EVENING, time: '' }], null);
		for (const day of [BEFORE, AFTER])
			expect(inTimeOrder(['svc0000a1', 'Traditional', 'Contemporary'], day)).toEqual([
				'Contemporary',
				'Traditional',
				'svc0000a1'
			]);
	});

	it('keeps a whole-day job and anything that is no service last', () => {
		const list = ['Both services', 'Traditional', 'Contemporary'].sort(byServiceTime(AFTER));
		expect(list).toEqual(['Contemporary', 'Traditional', 'Both services']);
	});

	it('sorts rows of many days by day, each in its own order', () => {
		const rows = [AFTER, BEFORE].flatMap((date) =>
			['Traditional', 'Contemporary'].map((service) => ({ date, service }))
		);
		expect(byDayThenService(rows, (r) => r).map((r) => `${r.date} ${r.service}`)).toEqual([
			`${BEFORE} Traditional`,
			`${BEFORE} Contemporary`,
			`${AFTER} Contemporary`,
			`${AFTER} Traditional`
		]);
	});
});

describe('the seats of a row', () => {
	const slots: Slots = {
		tradStream: 'Sam',
		tradSound: 'Pat',
		tradPro: 'Sam',
		tradCamera: '',
		contSound: 'Sam',
		contPro: 'Pat'
	};
	const STORED: SlotKey[] = [
		'tradStream',
		'tradSound',
		'tradPro',
		'tradCamera',
		'contSound',
		'contPro'
	];

	it('are read in time order when the date is given', () => {
		const services = (date: string) => [
			...new Set(serviceSlots(slots, date).map((k) => k.slice(0, 4)))
		];
		expect(services(AFTER)).toEqual(['cont', 'trad']);
		expect(services(BEFORE)).toEqual(['trad', 'cont']);
		expect(servicesOn(slots, AFTER)).toEqual(['Contemporary', 'Traditional']);
		expect(jobsOf({ slots, date: AFTER }, 'Sam').map((j) => j.service)[0]).toBe('Contemporary');
		expect(jobsOf({ slots, date: BEFORE }, 'Sam').map((j) => j.service)[0]).toBe('Traditional');
	});

	it('keep the stored order without one: the draft and stored strings use it', () => {
		const stored = [...STORED].sort(bySlot);
		expect(serviceSlots(slots)).toEqual(stored);
		expect(stored.map((k) => k.slice(0, 4))).toEqual([
			'trad',
			'trad',
			'trad',
			'trad',
			'cont',
			'cont'
		]);
		expect(allSlots(slots).filter((k) => STORED.includes(k))).toEqual(stored);
		expect(servicesOn(slots, '2026-12-06')).toEqual(['Contemporary', 'Traditional']);
	});
});
