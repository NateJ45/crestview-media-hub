// "Who could fill it" on the coordinator overview: trained, on rota, free that Sunday,
// happy with the service; standby first, backups last, lightest load first.
import { describe, expect, it } from 'vitest';
import type { Person, Service, Training } from '#lib/rota-types.js';
import { fillCandidates, serviceFit } from './admin-fill';

function person(rota: string, over: Partial<Person> = {}): Person {
	return {
		rota,
		full: `${rota} Example`,
		status: 'On rota',
		email: '',
		services: 'Both',
		maxPerMonth: '',
		best: '',
		prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
		until: null,
		colour: '',
		...over
	};
}
function trained(rota: string, over: Partial<Training> = {}): Training {
	return {
		name: `${rota} Example`,
		camera: 'Trained',
		sound: 'Trained',
		pro: 'Trained',
		stream: 'Trained',
		note: '',
		...over
	};
}
function service(
	id: string,
	date: string,
	over: Partial<Service['slots']> = {},
	more: Partial<Service> = {}
): Service {
	return {
		id,
		date,
		special: false,
		note: '',
		slots: {
			tradStream: 'Zed',
			tradSound: 'Zed',
			tradPro: 'Zed',
			tradCamera: 'Zed',
			contSound: 'Zed',
			contPro: 'Zed',
			...over
		},
		away: [],
		standby: '',
		learning: '',
		...more
	};
}

describe('serviceFit', () => {
	it('reads the Roster services answers', () => {
		expect(serviceFit('Both', 'Traditional')).toBe('yes');
		expect(serviceFit('', 'Contemporary')).toBe('yes');
		expect(serviceFit('Traditional', 'Traditional')).toBe('yes');
		expect(serviceFit('Traditional', 'Contemporary')).toBe('no');
		expect(serviceFit('Traditional, Contemporary backup', 'Contemporary')).toBe('backup');
		expect(serviceFit('Traditional, Contemporary backup', 'Traditional')).toBe('yes');
	});
});

describe('fillCandidates', () => {
	it('lists only open slots, the earlier service first', () => {
		const out = fillCandidates(
			[service('a', '2026-11-29', { tradSound: '', contPro: '' }), service('b', '2026-12-06')],
			[person('Sam')],
			[trained('Sam')]
		);
		expect(out.map((o) => `${o.id}:${o.slot}`)).toEqual(['a:contPro', 'a:tradSound']);
	});

	it('leaves out the untrained, the away, the already busy, the paused and the unwilling', () => {
		const out = fillCandidates(
			[service('a', '2026-11-29', { contSound: '', tradPro: 'Busy' }, { away: ['Away'] })],
			[
				person('Sam'),
				person('Learner'),
				person('Away'),
				person('Busy'),
				person('Paused', { status: 'Paused' }),
				person('Trad', { services: 'Traditional' }),
				person('NoSound', {
					prefs: { never: 'Sound', notRunning: '', with: '', notWith: '', fav: '' }
				})
			],
			[
				trained('Sam'),
				trained('Learner', { sound: 'Training' }),
				trained('Away'),
				trained('Busy'),
				trained('Paused'),
				trained('Trad'),
				trained('NoSound')
			]
		);
		expect(out[0].candidates.map((c) => c.name)).toEqual(['Sam', 'Learner']);
		expect(out[0].candidates[1].beside).toBe(true);
	});

	it('leaves out anyone already serving their monthly maximum of Sundays that month', () => {
		const out = fillCandidates(
			[
				service('a', '2026-12-06', { contSound: 'Full', contPro: 'Room' }),
				service('b', '2026-12-13', { tradSound: 'Full' }),
				service('c', '2026-12-20', { contSound: '' })
			],
			[
				person('Full', { maxPerMonth: '2' }),
				person('Room', { maxPerMonth: '2' }),
				person('Any', { maxPerMonth: '' })
			],
			[trained('Full'), trained('Room'), trained('Any')]
		);
		expect(out[0].candidates.map((c) => c.name)).toEqual(['Any', 'Room']);
	});

	it('puts the standby first, backups last, and the lightest load first', () => {
		const out = fillCandidates(
			[
				service('a', '2026-11-29', { contSound: '' }, { standby: 'Standby' }),
				service('b', '2026-12-06', { tradSound: 'Busy', tradPro: 'Busy' })
			],
			[
				person('Busy'),
				person('Free'),
				person('Backup', { services: 'Traditional, Contemporary backup' }),
				person('Standby')
			],
			[trained('Busy'), trained('Free'), trained('Backup'), trained('Standby')]
		);
		expect(
			out[0].candidates.map(({ name, standby, backup, load, beside }) => ({
				name,
				standby,
				backup,
				load,
				beside
			}))
		).toEqual([
			{ name: 'Standby', standby: true, backup: false, load: 0, beside: false },
			{ name: 'Free', standby: false, backup: false, load: 0, beside: false },
			{ name: 'Busy', standby: false, backup: false, load: 2, beside: false },
			{ name: 'Backup', standby: false, backup: true, load: 0, beside: false }
		]);
	});

	it('says what putting each person in would mean, and what the past says about them', () => {
		const out = fillCandidates(
			[
				service('a', '2026-12-06', { contSound: '' }),
				service('b', '2026-12-13', { tradSound: 'Pat' }),
				service('c', '2026-12-20', { tradPro: 'Pat' })
			],
			[person('Pat', { maxPerMonth: '4' }), person('Jordan')],
			[trained('Pat'), trained('Jordan')],
			4,
			new Map(),
			undefined,
			{ lastServed: new Map([['Pat', '2026-11-22']]), offers: new Map([['Jordan', 2]]) }
		);
		const pat = out[0].candidates.find((c) => c.name === 'Pat');
		const jordan = out[0].candidates.find((c) => c.name === 'Jordan');
		// Pat already serves two Sundays in December: this would be the third.
		expect(pat).toMatchObject({ monthAfter: 3, monthMax: 4, lastServed: '2026-11-22', offered: 0 });
		expect(jordan).toMatchObject({ monthAfter: 1, monthMax: 0, lastServed: null, offered: 2 });
	});

	it('puts people still Training after the trained, furthest along their path first', () => {
		const out = fillCandidates(
			[service('a', '2026-11-29', { tradCamera: '' })],
			[person('New'), person('Along'), person('Pro')],
			[
				trained('New', { camera: 'Training' }),
				trained('Along', { camera: 'Training' }),
				trained('Pro')
			],
			4,
			new Map([['Along:camera', 2]])
		);
		expect(out[0].candidates.map((c) => [c.name, c.beside])).toEqual([
			['Pro', false],
			['Along', true],
			['New', true]
		]);
	});

	it('matches Training rows by full name or rota name, and caps the list', () => {
		const people = ['A', 'B', 'C', 'D', 'E'].map((n) => person(n));
		const training = people.map((p, i) => ({ ...trained(p.rota), name: i % 2 ? p.rota : p.full }));
		const out = fillCandidates(
			[service('a', '2026-11-29', { tradCamera: '' })],
			people,
			training,
			3
		);
		expect(out[0].candidates.map((c) => c.name)).toEqual(['A', 'B', 'C']);
	});
});
