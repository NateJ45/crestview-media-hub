import { describe, expect, it } from 'vitest';
import { coversByDate, sundayCover } from './sunday-cover.js';
import { NOT_NEEDED } from './rota-types.js';

const full = {
	tradStream: 'Sam',
	tradSound: 'Pat',
	tradPro: 'Jordan',
	tradCamera: NOT_NEEDED,
	contSound: 'Alex',
	contPro: 'Casey'
};

describe('sundayCover', () => {
	it('counts the needed service jobs and who said yes', () => {
		const c = sundayCover('2026-12-13', [{ id: 'a', slots: full }], {
			a: { tradSound: { status: 'confirmed' }, tradPro: { status: 'not-yet' } }
		})!;
		expect(c).toMatchObject({ needed: 5, filled: 5, open: 0, yes: 1, teams: 'AV' });
		expect(c.line).toBe('Sun, Dec 13: every job filled, 1 of 5 said yes');
	});

	it('names Photo when someone is on it, and never counts an empty Photo as open', () => {
		const withPhoto = sundayCover('2026-12-13', [
			{ id: 'a', slots: { ...full, photo: 'Quinn', video: '' } }
		])!;
		expect(withPhoto).toMatchObject({ needed: 6, filled: 6, open: 0, teams: 'AV and Photo' });
		expect(withPhoto.line).toBe('Sun, Dec 13, AV and Photo: every job filled, 0 of 6 said yes');
		const both = sundayCover('2026-12-13', [
			{ id: 'a', slots: { ...full, photo: 'Quinn', video: 'Lee' } }
		])!;
		expect(both.teams).toBe('AV, Photo and Video');
	});

	it('says how many jobs are open, across every row of the date', () => {
		const c = sundayCover('2026-12-24', [
			{ id: 'a', slots: { ...full, tradSound: '' } },
			{ id: 'b', slots: { ...full, contPro: '', contSound: '' } }
		])!;
		expect(c).toMatchObject({ needed: 10, open: 3, filled: 7 });
		expect(c.words).toBe('3 jobs open, 0 of 7 said yes');
	});

	it('has nothing to say for a day with no jobs', () => {
		const none = Object.fromEntries(Object.keys(full).map((k) => [k, NOT_NEEDED]));
		expect(sundayCover('2026-12-13', [{ id: 'a', slots: none }])).toBeNull();
	});

	it('gives one cover a date, in date order', () => {
		const list = coversByDate([
			{ id: 'b', date: '2026-12-20', slots: full },
			{ id: 'a', date: '2026-12-13', slots: { ...full, tradSound: '' } }
		]);
		expect(list.map((c) => [c.date, c.open])).toEqual([
			['2026-12-13', 1],
			['2026-12-20', 0]
		]);
	});
});
