import { describe, expect, it } from 'vitest';
import { fullRota, rotaDay } from './full-rota.js';
import type { Service } from './rota-types.js';

const svc = (over: Partial<Service> & { id: string; date: string }): Service => ({
	special: false,
	note: '',
	slots: {
		tradStream: 'Morgan',
		tradSound: 'Pat',
		tradPro: '',
		tradCamera: 'Lee',
		contSound: 'Jordan',
		contPro: '—'
	},
	away: ['Sam'],
	standby: 'Robin',
	learning: '',
	...over
});

describe('full rota', () => {
	it('never carries the away list or anything but names, jobs, standby, learning and the note', () => {
		const d = rotaDay(svc({ id: '2026-12-06', date: '2026-12-06' }), 'Pat', []);
		expect(Object.keys(d).sort()).toEqual(
			[
				'changed',
				'date',
				'id',
				'jobs',
				'learning',
				'mine',
				'note',
				'open',
				'special',
				'standby'
			].sort()
		);
		expect(JSON.stringify(fullRota([svc({ id: 'a', date: '2026-12-06' })], 'Pat'))).not.toContain(
			'Sam'
		);
	});

	it('marks the viewer and counts only service jobs as open', () => {
		const d = rotaDay(
			svc({
				id: 'x',
				date: '2026-12-06',
				slots: {
					tradStream: 'Morgan',
					tradSound: 'Pat',
					tradPro: '',
					tradCamera: '',
					contSound: 'Jordan',
					contPro: '—',
					photo: ''
				}
			}),
			'Pat',
			['photo']
		);
		expect(d.open).toBe(2);
		expect(d.mine).toBe(true);
		expect(d.jobs.filter((j) => j.mine).map((j) => j.key)).toEqual(['tradSound']);
		expect(d.jobs.map((j) => j.key)).toContain('photo');
	});

	it('leaves out Photo and Video when the Sheet has no such columns', () => {
		const d = rotaDay(svc({ id: 'x', date: '2026-12-06' }), '', ['photo', 'video']);
		expect(d.jobs.map((j) => j.key)).not.toContain('photo');
		expect(d.mine).toBe(false);
	});

	it('groups by month and lists each person with the viewer first', () => {
		const r = fullRota(
			[
				svc({ id: '2026-12-27', date: '2026-12-27' }),
				svc({ id: '2027-01-03', date: '2027-01-03', learning: 'Alex' })
			],
			'Pat'
		);
		expect(r.months.map((m) => [m.key, m.days.length])).toEqual([
			['2026-12', 1],
			['2027-01', 1]
		]);
		expect(r.people[0].name).toBe('Pat');
		expect(r.people.map((p) => p.name).slice(1)).toEqual([
			'Alex',
			'Jordan',
			'Lee',
			'Morgan',
			'Robin'
		]);
		expect(r.people.find((p) => p.name === 'Alex')!.days[0].jobs).toEqual(['Learning']);
		expect(r.people[0].days[0].jobs).toEqual(['Traditional Sound']);
		expect(r.people.some((p) => p.name === '—')).toBe(false);
		// The grid's chips: the job's colour key and service, or standby and learning.
		expect(r.people[0].days[0].parts).toEqual([
			{ tone: 'sound', job: 'Sound', service: 'Traditional' }
		]);
		expect(r.people.find((p) => p.name === 'Alex')!.days[0].parts).toEqual([
			{ tone: 'learning', job: 'Learning', service: '' }
		]);
	});
});

describe('answers on the rota', () => {
	it('marks a named place yes or not yet only when asked', () => {
		const s = svc({ id: 'a', date: '2026-12-06' });
		expect(rotaDay(s, 'Pat', []).jobs.every((j) => j.yes === undefined)).toBe(true);
		const d = rotaDay(s, 'Pat', [], (_s, name) => name === 'Morgan');
		const by = (n: string) => d.jobs.find((j) => j.name === n)?.yes;
		expect(by('Morgan')).toBe(true);
		expect(by('Lee')).toBe(false);
		// An open place and a place not needed carry no answer at all.
		expect(
			d.jobs.filter((j) => j.name === '' || j.name === '—').every((j) => j.yes === undefined)
		).toBe(true);
	});
});
