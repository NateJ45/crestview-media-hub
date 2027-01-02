// The Schedule's five warnings, and that they are the cover list's own rules.
import { describe, expect, it } from 'vitest';
import {
	askedNotTo,
	monthDaysOf,
	monthKey,
	slotWarnings,
	warningWord,
	type FillFacts,
	type WarnRow
} from './slot-warnings';

const TRAINED: FillFacts = {
	max: 0,
	levels: { camera: 'Trained', sound: 'Trained', pro: 'Trained', stream: 'Trained' }
};
const row = (date: string, slots: WarnRow['slots'] = {}, away: string[] = []): WarnRow => ({
	date,
	slots,
	away
});
const check = (person: string, r: WarnRow, slot: Parameters<typeof warningWord>[3], f = TRAINED) =>
	slotWarnings({ person, row: r, slot, facts: f, days: undefined }).map((w) =>
		warningWord(w, r, person, slot)
	);

describe('slotWarnings', () => {
	it('says nothing for a trained, free person', () => {
		expect(check('Pat', row('2026-12-06', { tradSound: 'Pat' }), 'tradSound')).toEqual([]);
	});

	it('says nothing for nobody, "Not needed" or a name the Roster does not know', () => {
		const r = row('2026-12-06');
		expect(check('', r, 'tradSound')).toEqual([]);
		expect(check('Not needed', r, 'tradSound')).toEqual([]);
		expect(
			slotWarnings({
				person: 'Guest',
				row: r,
				slot: 'tradSound',
				facts: undefined,
				days: undefined
			})
		).toEqual([]);
	});

	it('Away that day', () => {
		expect(check('Pat', row('2026-12-06', {}, ['Pat']), 'tradSound')).toEqual(['Away that day']);
	});

	it('Already on this service, or on that Sunday for the other service', () => {
		const r = row('2026-12-06', { tradSound: 'Pat', tradCamera: 'Pat', contPro: 'Sam' });
		expect(check('Pat', r, 'tradCamera')).toEqual(['Already on this service']);
		expect(check('Sam', r, 'tradStream')).toEqual(['Already on that Sunday']);
		// Their own job does not count against them.
		expect(check('Sam', r, 'contPro')).toEqual([]);
	});

	it('Over their monthly limit, counting this Sunday once', () => {
		const rows = [
			row('2026-12-06', { tradSound: 'Pat' }),
			row('2026-12-13', { tradSound: 'Pat' }),
			row('2026-12-20')
		];
		const days = monthDaysOf(rows).get(monthKey('Pat', '2026-12-20'));
		const two = { ...TRAINED, max: 2 };
		const at = (r: WarnRow) =>
			slotWarnings({ person: 'Pat', row: r, slot: 'tradSound', facts: two, days });
		expect(at(rows[2])).toEqual(['monthly']);
		// Already serving that Sunday: two of two is not over.
		expect(at(rows[1])).toEqual([]);
		expect(
			slotWarnings({ person: 'Pat', row: rows[2], slot: 'tradSound', facts: TRAINED, days })
		).toEqual([]);
	});

	it('Not trained yet, but someone still Training is not flagged', () => {
		const f = (level: string): FillFacts => ({
			max: 0,
			levels: { ...TRAINED.levels, camera: level }
		});
		const r = row('2026-12-06');
		expect(check('Pat', r, 'tradCamera', f(''))).toEqual(['Not trained yet']);
		expect(check('Pat', r, 'tradCamera', f('Not trained'))).toEqual(['Not trained yet']);
		expect(check('Pat', r, 'tradCamera', f('Training'))).toEqual([]);
	});

	it('cannot judge a job the Sheet has no Training column for', () => {
		expect(check('Pat', row('2026-12-06'), 'photo')).toEqual([]);
		expect(
			check('Pat', row('2026-12-06'), 'photo', { max: 0, levels: { photo: 'Not trained' } })
		).toEqual(['Not trained yet']);
	});

	it('Asked not to do this job, and only that job', () => {
		const f: FillFacts = { ...TRAINED, never: ['camera'] };
		const r = row('2026-12-06');
		expect(check('Pat', r, 'tradCamera', f)).toEqual(['Asked not to do this job']);
		expect(check('Pat', r, 'tradSound', f)).toEqual([]);
		// Their own words, whatever the capitals, by the word the job is stored under.
		expect(askedNotTo('Never camera, or sound', 'Camera')).toBe(true);
		expect(askedNotTo('ProPresenter', 'Camera')).toBe(false);
		expect(askedNotTo('', 'Camera')).toBe(false);
	});

	it('lists every reason, in a fixed order', () => {
		const r = row('2026-12-06', { tradSound: 'Pat' }, ['Pat']);
		const f: FillFacts = { max: 0, levels: { camera: '' }, never: ['camera'] };
		expect(check('Pat', r, 'tradCamera', f)).toEqual([
			'Away that day',
			'Already on this service',
			'Asked not to do this job',
			'Not trained yet'
		]);
	});
});
