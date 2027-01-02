// The words on an open job and how its places are named (open-jobs.ts). Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	bandPlace,
	firstNames,
	openNote,
	placeKey,
	seatsNamed,
	withoutPlaces
} from './open-jobs.js';
import type { LeadSeat } from './service-lead.js';
import { ownOpenWords } from './service-page.js';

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

describe('withoutPlaces', () => {
	const vocals = { team: 'band', job: 'Vocals', keys: ['a', 'b'] };
	const lines = [
		{ at: 'Contemporary', jobs: [job, vocals] },
		{ at: 'Traditional', jobs: [job] }
	];
	it('takes the filled places off that job at that service, and the job with its last one', () => {
		const one = withoutPlaces(lines, 'Contemporary', vocals, 1);
		expect(one[0].jobs).toEqual([job, { ...vocals, keys: ['b'] }]);
		expect(one[1]).toEqual(lines[1]);
		expect(withoutPlaces(one, 'Contemporary', vocals, 1)[0].jobs).toEqual([job]);
		expect(withoutPlaces(lines, 'Traditional', job, 1).map((l) => l.at)).toEqual(['Contemporary']);
	});
});

describe('ownOpenWords', () => {
	const n = (open: number, total: number) => ({ open, total });
	it('says a leader’s own teams first, and the others after them', () => {
		expect(ownOpenWords(n(10, 20), n(1, 6))).toEqual({
			own: '1 place open',
			others: '9 in other teams'
		});
		expect(ownOpenWords(n(9, 20), n(0, 6))).toEqual({
			own: 'All filled',
			others: '9 in other teams'
		});
		expect(ownOpenWords(n(3, 20), n(3, 20))).toEqual({ own: '3 places open', others: '' });
	});
	it('is the plain count where nothing that day is theirs', () => {
		expect(ownOpenWords(n(4, 9), undefined)).toEqual({ own: '4 places open', others: '' });
		expect(ownOpenWords(n(4, 9), n(0, 0))).toEqual({ own: '4 places open', others: '' });
		expect(ownOpenWords(undefined, undefined).own).toBe('');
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
