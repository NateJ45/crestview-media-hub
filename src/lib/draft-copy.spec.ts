import { describe, expect, it } from 'vitest';
import { NOT_NEEDED, type Service } from './rota-types.js';
import { copyPreview, emptyJobs, resultLine, type CopyRow } from './draft-copy.js';

const blank = (): Service['slots'] =>
	({
		tradStream: '',
		tradSound: '',
		tradPro: '',
		tradCamera: '',
		contSound: '',
		contPro: ''
	}) as unknown as Service['slots'];
const row = (id: string, date: string, slots: Partial<Service['slots']>, away: string[] = []) =>
	({ id, date, slots: { ...blank(), ...slots }, away }) as CopyRow;

describe('copyPreview', () => {
	const draft = [
		row('a', '2026-12-07', { tradSound: 'Sam', tradPro: 'Pat', contSound: 'Jordan' }),
		row('b', '2026-12-14', { tradSound: 'Sam', tradPro: 'Pat' })
	];
	const schedule = [row('a', '2026-12-07', {}), row('b', '2026-12-14', {})];

	it('fills empty jobs up to the date given and leaves later Sundays alone', () => {
		expect(copyPreview(draft, schedule, '2026-12-07')).toEqual({
			filled: 3,
			// The three jobs the draft leaves blank stay open.
			open: 3,
			reasons: '3 with no name in the draft'
		});
		expect(copyPreview(draft, schedule, '2026-12-14').filled).toBe(5);
	});

	it('a blank date uses the whole draft', () => {
		expect(copyPreview(draft, schedule, '').filled).toBe(5);
	});

	it('has nothing to fill when the Schedule is already full', () => {
		const all = {
			tradStream: 'Lee',
			tradSound: 'Lee',
			tradPro: 'Lee',
			tradCamera: 'Lee',
			contSound: 'Kai',
			contPro: 'Kai'
		};
		const full = [row('a', '2026-12-07', all), row('b', '2026-12-14', all)];
		expect(copyPreview(draft, full, '')).toEqual({ filled: 0, open: 0, reasons: '' });
	});

	it('names why a job stays open: away, already on that service, no name', () => {
		const d = [
			row('a', '2026-12-07', { tradSound: 'Sam', tradPro: 'Pat', tradStream: 'Jordan' }, ['Sam']),
			row('b', '2026-12-14', { tradSound: 'Pat', contSound: NOT_NEEDED })
		];
		const s = [row('a', '2026-12-07', {}, []), row('b', '2026-12-14', { tradPro: 'Pat' })];
		const p = copyPreview(d, s, '');
		// a: Sam away; Pat and Jordan fill; the rest of a has no name. b: Pat already on Traditional.
		expect(p.filled).toBe(2);
		expect(p.reasons).toContain('1 away');
		expect(p.reasons).toContain('1 already on that service');
		expect(p.open).toBe(p.reasons.split(', ').reduce((n, r) => n + Number(r.split(' ')[0]), 0));
	});

	it('never counts the same person twice on one service', () => {
		const d = [row('a', '2026-12-07', { tradSound: 'Sam', tradPro: 'Sam' })];
		const p = copyPreview(d, [row('a', '2026-12-07', {})], '');
		expect(p.filled).toBe(1);
		expect(p.reasons).toContain('1 already on that service');
	});
});

describe('emptyJobs and resultLine', () => {
	it('counts empty jobs in range', () => {
		const s = [row('a', '2026-12-07', { tradSound: 'Sam' }), row('b', '2026-12-14', {})];
		expect(emptyJobs(s, '2026-12-01', '2026-12-07')).toBe(5);
		expect(emptyJobs(s, '2026-12-01', '')).toBe(11);
	});
	it('words the result', () => {
		expect(resultLine(17, 3)).toBe('14 jobs filled, 3 still open');
		expect(resultLine(4, 4)).toBe('0 jobs filled, 4 still open');
	});
});
