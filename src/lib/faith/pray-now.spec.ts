// Faith across the hub: the office for the church clock, the season words, the office's Close and
// the rail's "Other seasons" fold. Placeholder labels only.
import { describe, expect, it } from 'vitest';
import { churchDate, officeAtNow, officeClose, officeNow, sceneKey, seasonOf } from './pray-now';
import { foldSeasons, isSeasonHeading } from './liturgy';

describe('officeNow', () => {
	it('names the office, its hours, the season and the art from one table', () => {
		const v = officeNow('2026-12-06', 21);
		expect(v.office).toBe('compline');
		expect(v.name).toBe('Compline');
		expect(v.hours).toBe('Night, 9 p.m. to 5 a.m.');
		expect(v.seasonWord).toBe('Advent');
		expect(v.scene).toBe('night-advent');
		expect(v.href).toBe('/my/office?office=compline');
		expect(officeNow('2027-07-04', 13).scene).toBe('noon');
	});

	it('uses the church clock and date, not the server’s', () => {
		// 03:30Z on 7 December is 10:30 p.m. on 6 December at the church.
		const now = new Date('2026-12-07T03:30:00Z');
		expect(churchDate(now)).toBe('2026-12-06');
		expect(officeAtNow(now).office).toBe('compline');
	});

	it('gives the season as the church-year word beside its look', () => {
		expect(seasonOf('2026-12-06')).toEqual({ season: 'advent', word: 'Advent', look: 'advent' });
		expect(seasonOf('2027-07-04').look).toBe('ordinary');
		expect(sceneKey('unknown')).toBeNull();
	});
});

describe('officeClose', () => {
	it('goes back where the person came from, else home', () => {
		expect(officeClose('/my/chat/hub/devotions', null)).toBe('/my/chat/hub/devotions');
		expect(officeClose(null, '/admin')).toBe('/admin');
		expect(officeClose(null, null)).toBe('/my');
	});

	it('never goes to another site or back to the office itself', () => {
		expect(officeClose('//elsewhere.example', null)).toBe('/my');
		expect(officeClose('https://elsewhere.example/my', null)).toBe('/my');
		expect(officeClose(null, '/my/office?office=evening')).toBe('/my');
		expect(officeClose('/sign-in', '/my/faith')).toBe('/my/faith');
	});
});

describe('foldSeasons', () => {
	const rail = [
		{ id: 'top', label: 'Placeholder office', major: true },
		{ id: 'p0-advent', label: 'Advent' },
		{ id: 'p0-christmas', label: 'Christmas' },
		{ id: 'p0-lent', label: 'Lent' },
		{ id: 'p0-trinity', label: 'Trinity Sunday' },
		{ id: 'p0-any', label: 'Occasions of Thanksgiving' },
		{ id: 'p1-confession', label: 'Confession of Sin' }
	];

	it('keeps the current season, folds the others in one row, drops nothing', () => {
		const out = foldSeasons(rail, 'advent');
		expect(out.map((i) => i.label)).toEqual([
			'Placeholder office',
			'Advent',
			'Other seasons',
			'Occasions of Thanksgiving',
			'Confession of Sin'
		]);
		const fold = out.find((i) => i.fold)!;
		expect(fold.fold!.map((i) => i.id)).toEqual(['p0-christmas', 'p0-lent', 'p0-trinity']);
		// Every anchor is still reachable, in reading order.
		const flat = out.flatMap((i) => (i.fold ? i.fold : [i])).map((i) => i.id);
		expect(flat.sort()).toEqual(rail.map((i) => i.id).sort());
	});

	it('folds every season in ordinary time, and leaves a rail without them alone', () => {
		const out = foldSeasons(rail, 'after-pentecost');
		expect(out.find((i) => i.fold)!.fold!.length).toBe(4);
		const plain = rail.filter((i) => !isSeasonHeading(i.label));
		expect(foldSeasons(plain, 'lent')).toEqual(plain);
	});
});
