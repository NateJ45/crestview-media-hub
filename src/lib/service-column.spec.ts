// The service page's left column (service-column.ts): finished and empty sections start as one line
// that says so, and only work this person can do is marked. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { columnLines } from './service-column.js';

type Data = Parameters<typeof columnLines>[0];
const data = (o: Record<string, unknown> = {}): Data =>
	({
		date: '2026-12-27',
		today: '2026-12-20',
		people: null,
		times: null,
		files: null,
		shoots: null,
		lead: null,
		...o
	}) as unknown as Data;
const lead = Promise.resolve(null);
const people = (filled: number, total: number) => ({ services: [{ filled, total }] });
const call = (words: string, edit: unknown = null) => ({ key: words, words, edit });
const times = (o: Record<string, unknown> = {}) => ({
	services: [{ title: 'Contemporary', time: '9:00 am' }],
	rehearsals: [],
	callTimes: [],
	...o
});
const files = (o: Record<string, unknown> = {}) => ({
	notes: [],
	docs: null,
	orderCame: false,
	readings: [],
	series: null,
	playlists: [],
	prep: null,
	manage: null,
	prepEdit: false,
	...o
});
const past = { date: '2026-12-13' };

describe('columnLines', () => {
	it('leaves out a section the person does not have', () => {
		expect(columnLines(data())).toEqual({});
	});

	it('marks open places for a leader, and folds a full day to "All filled"', () => {
		expect(columnLines(data({ people: people(9, 12), lead })).teams).toEqual({
			words: '3 needed',
			need: true,
			fold: false
		});
		expect(columnLines(data({ people: people(9, 12) })).teams?.need).toBe(false);
		expect(columnLines(data({ people: people(12, 12), lead })).teams).toEqual({
			words: 'All filled',
			need: false,
			fold: true
		});
	});

	it('folds a special service to its time, not its long name', () => {
		const services = [{ title: 'Christmas Eve, late service at 11:00 pm', time: null }];
		expect(columnLines(data({ times: times({ services }) })).times?.words).toBe('11:00 pm');
	});

	it('folds Times to the times themselves', () => {
		expect(columnLines(data({ times: times() })).times).toEqual({
			words: '9:00 am',
			need: false,
			fold: true
		});
	});

	it('marks "Be there by" only for a leader whose own team has none', () => {
		const edit = { kind: 'notes' };
		const there = (...rows: unknown[]) =>
			columnLines(data({ times: times({ callTimes: rows }) })).there;
		expect(there(call('', edit), call('8:00 am'))).toEqual({
			words: '1 not set',
			need: true,
			fold: false
		});
		expect(there(call('8:00 am', edit), call(''))).toMatchObject({ need: false, fold: true });
		expect(there(call('8:00 am', edit))).toMatchObject({ words: 'All set', fold: true });
		// A volunteer reads the times here, so they stay open once there are any.
		expect(there(call('8:00 am'), call(''))).toMatchObject({ need: false, fold: false });
		expect(there(call(''))).toMatchObject({ words: 'Not set yet', fold: true });
	});

	it('counts a rehearsal planned on the band’s own list as set', () => {
		const band = { edit: true, services: [{ title: 'Contemporary', needed: true, words: '' }] };
		const line = (rehearsals: unknown[]) =>
			columnLines(data({ times: times({ band, rehearsals }) })).band;
		expect(line([])).toEqual({ words: 'Rehearsal not set', need: true, fold: false });
		expect(line([{ service: 'Contemporary' }])).toEqual({
			words: 'Rehearsal set',
			need: false,
			fold: true
		});
	});

	it('says "None yet" in one line where there is nothing', () => {
		const none = { words: 'None yet', need: false, fold: true };
		const c = columnLines(
			data({
				shoots: { list: [], canAdd: true },
				files: files({ prep: [], notes: [{ note: '' }] })
			})
		);
		expect([c.shoots, c.files, c.prep, c.notes]).toEqual([none, none, none, none]);
	});

	it('marks what we are waiting for, and folds the list once it is all in', () => {
		const prep = (...s: string[]) =>
			columnLines(data({ files: files({ prepEdit: true, prep: s.map((status) => ({ status })) }) }))
				.prep;
		expect(prep('waiting', 'in')).toEqual({ words: '1 waiting', need: true, fold: false });
		expect(prep('in', 'not-needed')).toEqual({ words: 'All in', need: false, fold: true });
	});

	it('asks for nothing on a day that has gone', () => {
		const c = columnLines(
			data({
				...past,
				lead,
				people: people(9, 12),
				times: times({ callTimes: [call('', { kind: 'notes' })] }),
				files: files({ prepEdit: true, prep: [{ status: 'waiting' }] })
			})
		);
		expect(Object.values(c).filter((l) => l.need)).toEqual([]);
	});
});
