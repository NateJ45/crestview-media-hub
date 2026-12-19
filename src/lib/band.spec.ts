import { describe, expect, it } from 'vitest';
import {
	DEFAULT_POSITIONS,
	minimumBand,
	needsShort,
	serviceWarnings,
	parseServiceKey,
	seatsOf,
	bandTemplateFor,
	bandTypeOf,
	serviceKey,
	upcomingSundays
} from '#lib/band.js';

describe('positions', () => {
	it('has the ten starting positions with stable ids', () => {
		expect(DEFAULT_POSITIONS.map((p) => p.id)).toEqual([
			'leader',
			'lead-vocal',
			'vocals',
			'keys',
			'acoustic',
			'electric',
			'bass',
			'drums',
			'organ',
			'other'
		]);
		expect(new Set(DEFAULT_POSITIONS.map((p) => p.id)).size).toBe(DEFAULT_POSITIONS.length);
	});
});

describe('the numbers on the service types', () => {
	const n = {
		usual: [{ type: 'cont', positionId: 'vocals', needed: 2, optional: false }],
		changes: [
			{ type: 'cont', positionId: 'vocals', from: '', needed: 2 },
			{ type: 'cont', positionId: 'vocals', from: '2027-01-03', needed: 3 }
		],
		dated: [{ type: 'cont', positionId: 'vocals', date: '2027-01-10', needed: 0 }]
	};
	const need = (date: string) =>
		bandTemplateFor(n, serviceKey(date, 'cont'), date, DEFAULT_POSITIONS)[0]?.needed ?? 0;

	it('uses the number in force on the date, unless the date has its own', () => {
		expect(need('2026-12-27')).toBe(2);
		expect(need('2027-01-03')).toBe(3);
		expect(need('2027-01-10')).toBe(0);
	});

	it('keys a special service to the special band and an added service to its own', () => {
		expect(bandTypeOf('2026-12-24:special-christmas-eve')).toBe('special');
		expect(bandTypeOf('2026-12-27:trad')).toBe('trad');
		expect(bandTypeOf(serviceKey('2026-12-27', 'special', 'svcab12cd'))).toBe('svcab12cd');
	});
});

describe('service keys', () => {
	it('builds and parses them', () => {
		expect(serviceKey('2026-12-06', 'cont')).toBe('2026-12-06:cont');
		expect(serviceKey('2026-12-06', 'trad')).toBe('2026-12-06:trad');
		expect(serviceKey('2026-12-24', 'special', 'Christmas Eve!')).toBe(
			'2026-12-24:special-christmas-eve'
		);
		expect(parseServiceKey('2026-12-06:cont')).toEqual({
			serviceId: '2026-12-06',
			kind: 'cont',
			slug: ''
		});
		expect(parseServiceKey('2026-12-24:special-christmas-eve')).toEqual({
			serviceId: '2026-12-24',
			kind: 'special',
			slug: 'christmas-eve'
		});
		expect(parseServiceKey('nonsense')).toBeNull();
		expect(parseServiceKey('2026-12-06:other')).toBeNull();
	});
});

describe('the minimum band', () => {
	const seat = (positionId: string, person = 'Sam') => ({ positionId, person });
	it('needs someone to lead, a voice and a rhythm instrument, in neutral words', () => {
		const none = minimumBand([]);
		expect(none.ok).toBe(false);
		expect(none.missing).toHaveLength(3);
		for (const w of none.missing) expect(w).toMatch(/^Not yet/);
		expect(minimumBand([seat('lead-vocal'), seat('keys')]).ok).toBe(true);
		expect(minimumBand([seat('leader'), seat('vocals'), seat('acoustic')]).ok).toBe(true);
		expect(minimumBand([seat('leader'), seat('vocals'), seat('drums')]).missing).toEqual([
			'Not yet: a rhythm instrument (keys, acoustic guitar or organ)'
		]);
	});
	it('counts held seats only', () => {
		expect(minimumBand([seat('lead-vocal', ''), seat('keys', ' ')]).ok).toBe(false);
	});
});

describe('needsShort', () => {
	it('shortens an empty service to leader, voice, rhythm', () => {
		expect(needsShort(serviceWarnings([]).map((w) => w.word))).toEqual([
			'leader',
			'voice',
			'rhythm'
		]);
	});
	it('says nothing for a full band', () => {
		const seats = [
			{ positionId: 'leader', person: 'A' },
			{ positionId: 'vocals', person: 'B' },
			{ positionId: 'keys', person: 'C' }
		];
		expect(needsShort(serviceWarnings(seats).map((w) => w.word))).toEqual([]);
	});
});

describe('upcomingSundays', () => {
	it('starts today when today is a Sunday and steps a week at a time', () => {
		expect(upcomingSundays('2026-12-13', 3)).toEqual(['2026-12-13', '2026-12-20', '2026-12-27']);
	});
	it('starts on the next Sunday from a weekday', () => {
		expect(upcomingSundays('2026-12-10', 2)).toEqual(['2026-12-13', '2026-12-20']);
	});
});
