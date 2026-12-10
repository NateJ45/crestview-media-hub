import { describe, expect, it } from 'vitest';
import {
	DEFAULT_POSITIONS,
	DEFAULT_TEMPLATES,
	minimumBand,
	needsShort,
	serviceWarnings,
	parseServiceKey,
	seatsOf,
	serviceKey,
	upcomingSundays
} from '#lib/band.js';

describe('positions and templates', () => {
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

	it('Contemporary has the usual band, Traditional and special start empty', () => {
		const seats = seatsOf(DEFAULT_TEMPLATES.cont, DEFAULT_POSITIONS);
		expect(seats.filter((s) => s.positionId === 'vocals')).toHaveLength(2);
		expect(seats.find((s) => s.positionId === 'electric')?.optional).toBe(true);
		expect(seats.map((s) => s.positionId)[0]).toBe('leader');
		expect(DEFAULT_TEMPLATES.trad).toEqual([]);
		expect(DEFAULT_TEMPLATES.special).toEqual([]);
	});

	it('every template position exists', () => {
		const ids = new Set(DEFAULT_POSITIONS.map((p) => p.id));
		for (const rows of Object.values(DEFAULT_TEMPLATES))
			for (const r of rows) expect(ids.has(r.positionId)).toBe(true);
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
