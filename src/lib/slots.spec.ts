import { describe, expect, it } from 'vitest';
import { NOT_NEEDED, SERVICE_SLOT_KEYS, type Slots } from './rota-types.js';
import {
	allSlots,
	boardSlots,
	coverage,
	extraSlots,
	freeSeat,
	isSlotKey,
	openSeats,
	parseSlot,
	serviceSlots,
	slotKeyFor,
	slotsHeld
} from './slots.js';
import { JOBS, jobsOf } from './team.js';
import { SLOT_INFO } from './admin-info.js';

const base = Object.fromEntries(SERVICE_SLOT_KEYS.map((k) => [k, ''])) as Slots;
const row = (extra: Record<string, string>): Slots => ({ ...base, ...extra }) as Slots;

describe('seat keys', () => {
	it('keeps the old keys for seat 1 and refuses a second spelling', () => {
		expect(slotKeyFor('trad', 'sound')).toBe('tradSound');
		expect(slotKeyFor('day', 'photo')).toBe('photo');
		expect(slotKeyFor('trad', 'camera', 2)).toBe('trad:camera:2');
		expect(slotKeyFor('cont', 'camera')).toBe('cont:camera:1');
		expect(isSlotKey('trad:sound:1')).toBe(false);
		expect(isSlotKey('trad:sound:10')).toBe(false);
		expect(isSlotKey('nonsense')).toBe(false);
		expect(parseSlot('cont:abc-1:3')).toMatchObject({ part: 'cont', job: 'abc-1', seat: 3 });
	});

	it('answers for any seat like for an old one', () => {
		expect(JOBS['trad:camera:2']).toMatchObject({ service: 'Traditional', role: 'Camera' });
		expect(SLOT_INFO['trad:camera:2'].job).toBe('Camera 2');
		expect(SLOT_INFO.tradCamera.job).toBe('Camera');
		expect(SLOT_INFO['cont:camera:1'].job).toBe('Camera');
	});
});

describe('a date’s seats', () => {
	const slots = row({
		tradCamera: 'Sam',
		'trad:camera:2': '',
		'trad:camera:3': NOT_NEEDED,
		'cont:camera:1': 'Pat'
	});

	it('lists the old jobs always and extra ones only while needed', () => {
		expect(extraSlots(slots)).toEqual(['trad:camera:2', 'cont:camera:1']);
		expect(serviceSlots(slots)).toEqual([
			'tradStream',
			'tradSound',
			'tradPro',
			'tradCamera',
			'trad:camera:2',
			'contSound',
			'contPro',
			'cont:camera:1'
		]);
		expect(serviceSlots(base)).toEqual([...SERVICE_SLOT_KEYS]);
		expect(boardSlots([{ slots: base }, { slots }])).toHaveLength(8);
	});

	it('counts a person’s jobs and the coverage of each', () => {
		expect(slotsHeld(slots, 'Pat')).toEqual(['cont:camera:1']);
		expect(jobsOf({ slots }, 'Pat')).toHaveLength(1);
		expect(allSlots(row({ photo: 'Sam' }))).toContain('photo');
		expect(coverage(slots).find((c) => c.part === 'trad' && c.job === 'camera')).toEqual({
			part: 'trad',
			job: 'camera',
			filled: 1,
			needed: 2
		});
	});

	it('gives the lowest free seat and every seat a type asks for', () => {
		expect(freeSeat(slots, 'trad', 'camera')).toBe('trad:camera:3');
		expect(freeSeat(base, 'cont', 'camera')).toBe('cont:camera:1');
		expect([...openSeats([{ type: 'trad', job: 'camera', need: 3 }], 'trad')].sort()).toEqual([
			'trad:camera:2',
			'trad:camera:3',
			'tradCamera'
		]);
	});
});
