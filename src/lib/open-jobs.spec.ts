// The words on an open job and how its places are named (open-jobs.ts). Placeholder names only.
import { describe, expect, it } from 'vitest';
import { bandPlace, firstNames, openNote, placeKey, seatsNamed } from './open-jobs.js';
import type { LeadSeat } from './service-lead.js';

const job = { team: 'av', job: 'Sound', keys: ['contSound'] };
const seat = (over: Partial<LeadSeat>): LeadSeat =>
	({
		key: 'k',
		team: 'av',
		rowId: 'r1',
		slot: 'contSound',
		band: null,
		person: '',
		...over
	}) as LeadSeat;

describe('openNote', () => {
	it('says who was asked before who said no, and nothing otherwise', () => {
		expect(openNote(job)).toBe('');
		expect(openNote({ ...job, no: 'Riley' })).toBe("Riley can't");
		expect(openNote({ ...job, no: 'Riley', asked: 'Casey' })).toBe('asked Casey');
	});
});

describe('firstNames', () => {
	it('is each first name once, in words', () => {
		expect(firstNames(['Riley Example'])).toBe('Riley');
		expect(firstNames(['Riley Example', 'Riley Kim', 'Sam'])).toBe('Riley and Sam');
		expect(firstNames(['Riley', 'Sam', 'Casey'])).toBe('Riley, Sam and Casey');
		expect(firstNames(['', ' '])).toBe('');
	});
});

describe('seatsNamed', () => {
	const band = { serviceKey: 'r1:cont', positionId: 'drums', seat: 1, version: 3 };
	const seats = {
		'r1|contSound': seat({ key: 'r1|contSound' }),
		'r2|contSound': seat({ key: 'r2|contSound', rowId: 'r2' }),
		'r1|band:42': seat({ key: 'r1|band:42', team: 'band', slot: null, band })
	};
	it('finds a place by its slot on the right row, and a band place by what it is', () => {
		expect(seatsNamed(seats, 'r1', ['contSound']).map((s) => s.key)).toEqual(['r1|contSound']);
		const drums = bandPlace('r1:cont', 'drums', 1);
		expect(placeKey(seats['r1|band:42'])).toBe(drums);
		expect(seatsNamed(seats, 'r1', [drums, 'contPro']).map((s) => s.key)).toEqual(['r1|band:42']);
		expect(seatsNamed(undefined, 'r1', [drums])).toEqual([]);
	});
});
