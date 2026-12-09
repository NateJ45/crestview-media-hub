// The draft rota rules with made-up people (placeholder names) and made-up Sundays.
import { describe, expect, it } from 'vitest';
import type { Person, Service, Slots, Training } from '#lib/rota-types.js';
import { draftPlan, stillValid, type DraftInput } from './rota-draft';

const filled: Slots = {
	tradStream: '—',
	tradSound: '—',
	tradPro: '—',
	tradCamera: '—',
	contSound: '—',
	contPro: '—'
};
const row = (date: string, slots: Partial<Slots> = {}, extra: Partial<Service> = {}): Service => ({
	id: date,
	date,
	special: false,
	note: '',
	slots: { ...filled, ...slots },
	away: [],
	standby: '',
	learning: '',
	...extra
});
const person = (rota: string, extra: Partial<Person> = {}): Person => ({
	rota,
	full: `${rota} Example`,
	status: 'On rota',
	email: '',
	services: 'Both',
	maxPerMonth: '4',
	best: 'Email',
	prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
	until: null,
	colour: '',
	...extra
});
const trained = (rota: string, extra: Partial<Training> = {}): Training => ({
	name: `${rota} Example`,
	camera: 'Not trained',
	sound: 'Trained',
	pro: 'Not trained',
	stream: 'Not trained',
	note: '',
	...extra
});
const prefs = (p: Partial<Person['prefs']>) => ({
	prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '', ...p }
});

const OPEN = { contSound: '' };
function input(over: Partial<DraftInput> & { names?: string[] } = {}): DraftInput {
	const names = over.names ?? ['Sam', 'Pat'];
	return {
		rows: [row('2026-12-06', OPEN)],
		people: names.map((n) => person(n)),
		training: names.map((n) => trained(n)),
		from: '2026-12-01',
		to: '2027-01-31',
		...over
	};
}
const picks = (i: DraftInput) => draftPlan(i).map((s) => s.pick?.name ?? null);

describe('fairness and rest', () => {
	it('picks who has served least over the last quarter, and names the runner-up', () => {
		const i = input({
			rows: [
				row('2026-10-04', { contSound: 'Pat' }),
				row('2026-11-01', { contSound: 'Pat' }),
				row('2026-11-08', { contSound: 'Sam' }),
				row('2026-12-06', OPEN)
			]
		});
		const [s] = draftPlan(i);
		expect(s.pick).toMatchObject({ name: 'Sam' });
		expect(s.pick!.reasons).toEqual([
			'Trained',
			'Last served 4 weeks before',
			'Asked for up to 4 a month, this makes 1 in December'
		]);
		expect(s.next!.name).toBe('Pat');
	});

	it('shares a run of Sundays out and avoids back to back weeks', () => {
		const rows = ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'].map((d) => row(d, OPEN));
		expect(picks(input({ rows }))).toEqual(['Pat', 'Sam', 'Pat', 'Sam']);
	});

	it('prefers the rested person even when they have served more', () => {
		const i = input({
			rows: [
				row('2026-10-04', { contSound: 'Sam' }),
				row('2026-10-11', { contSound: 'Sam' }),
				row('2026-11-29', { contSound: 'Pat' }),
				row('2026-12-06', OPEN)
			]
		});
		expect(picks(i)).toEqual(['Sam']);
	});

	it('never goes past the monthly maximum, and says why nobody is left', () => {
		const i = input({
			names: ['Sam'],
			people: [person('Sam', { maxPerMonth: '1' })],
			rows: [row('2026-12-06', { contSound: 'Sam' }), row('2026-12-20', OPEN)]
		});
		const [s] = draftPlan(i);
		expect(s.pick).toBeNull();
		expect(s.gap).toBe('Of those who can do Sound: 1 is at their monthly limit.');
	});

	it('treats "every Sunday is OK" as no limit', () => {
		const i = input({
			names: ['Sam'],
			people: [person('Sam', { maxPerMonth: '5' })],
			rows: [
				row('2026-12-06', { contSound: 'Sam' }),
				row('2026-12-13', { contSound: 'Sam' }),
				row('2026-12-20', OPEN)
			]
		});
		expect(picks(i)).toEqual(['Sam']);
	});
});

describe('who may be suggested', () => {
	it('never books one person into two jobs on one Sunday', () => {
		const i = input({
			names: ['Sam'],
			rows: [row('2026-12-06', { tradSound: '', contSound: '' })]
		});
		expect(picks(i)).toEqual(['Sam', null]);
		expect(draftPlan(i)[1].gap).toContain('already on that day');
	});

	it('fills the job only one person can do before using them elsewhere', () => {
		const i = input({
			rows: [row('2026-12-06', { tradSound: '', contPro: '' })],
			training: [trained('Sam', { pro: 'Trained' }), trained('Pat')]
		});
		expect(picks(i)).toEqual(['Pat', 'Sam']);
	});

	it('leaves out away, finished, wrong service and not on the rota', () => {
		const i = input({
			names: [],
			rows: [row('2026-12-06', OPEN, { away: ['Sam'] })],
			people: [
				person('Sam'),
				person('Pat', { until: '2026-11-30' }),
				person('Lee', { services: 'Traditional' }),
				person('Drew', { status: 'Paused' })
			],
			training: ['Sam', 'Pat', 'Lee', 'Drew'].map((n) => trained(n))
		});
		const [s] = draftPlan(i);
		expect(s.pick).toBeNull();
		expect(s.gap).toBe(
			'Of those who can do Sound: 1 is away, 1 does not do that service, 1 has finished on the rota by then.'
		);
	});

	it('says when nobody is trained at all', () => {
		const i = input({ training: [] });
		expect(draftPlan(i)[0].gap).toBe('Nobody on the rota is trained or training for Sound yet.');
	});

	it('puts trained before learning, backup and "never these weeks" last', () => {
		const learner = input({ training: [trained('Sam'), trained('Pat', { sound: 'Training' })] });
		expect(picks(learner)).toEqual(['Sam']);
		const backup = input({
			people: [person('Pat', { services: 'Traditional, Contemporary backup' }), person('Sam')]
		});
		expect(picks(backup)).toEqual(['Sam']);
		const never = input({ people: [person('Pat', prefs({ never: '1st' })), person('Sam')] });
		expect(picks(never)).toEqual(['Sam']);
	});

	it('still uses someone against a wish rather than leaving the job empty, and says so', () => {
		const i = input({ names: ['Pat'], people: [person('Pat', prefs({ never: '1st' }))] });
		expect(draftPlan(i)[0].pick!.reasons).toContain('Asked not to serve 1st Sundays');
	});

	it('skips filled jobs, jobs not needed and empty Photo and Video', () => {
		const i = input({
			rows: [row('2026-12-06', { contSound: 'Sam', photo: '', video: '' })]
		});
		expect(draftPlan(i)).toEqual([]);
	});
});

describe('buddies', () => {
	it('keeps a new volunteer with their buddy', () => {
		const rows = [
			row('2026-11-01', { contSound: 'Pat' }),
			row('2026-12-06', { tradSound: 'Lee', contSound: '' })
		];
		const names = ['Sam', 'Pat', 'Lee'];
		const plain = input({ names, rows });
		expect(picks(plain)).toEqual(['Sam']);
		expect(picks({ ...plain, buddies: { Pat: 'Lee' } })).toEqual(['Pat']);
		expect(draftPlan({ ...plain, buddies: { Pat: 'Lee' } })[0].pick!.reasons).toContain(
			'With their buddy, Lee'
		);
	});
});

describe('determinism', () => {
	it('gives the same plan whatever order the lists arrive in', () => {
		const names = ['Sam', 'Pat', 'Lee', 'Alex'];
		const rows = ['2026-12-06', '2026-12-13', '2026-12-20'].map((d) =>
			row(d, { tradSound: '', contSound: '' })
		);
		const a = draftPlan(input({ names, rows }));
		const b = draftPlan(input({ names: [...names].reverse(), rows: [...rows].reverse() }));
		expect(b).toEqual(a);
		expect(a.every((s) => s.pick)).toBe(true);
	});

	it('does not change the rows it was given', () => {
		const rows = [row('2026-12-06', OPEN)];
		draftPlan(input({ rows }));
		expect(rows[0].slots.contSound).toBe('');
	});
});

describe('checking an acceptance', () => {
	it('allows a valid pick once and refuses a second job that day or a filled slot', () => {
		const i = input({ rows: [row('2026-12-06', { tradSound: '', contSound: '' })] });
		expect(
			stillValid(i, [
				{ serviceId: '2026-12-06', slot: 'contSound', person: 'Sam' },
				{ serviceId: '2026-12-06', slot: 'tradSound', person: 'Sam' },
				{ serviceId: '2026-12-06', slot: 'contSound', person: 'Pat' },
				{ serviceId: '2026-12-06', slot: 'tradSound', person: 'Pat' }
			])
		).toEqual([true, false, false, true]);
	});
});

describe('job alternation', () => {
	const names = ['Sam', 'Pat'];
	const sundays = ['2026-12-06', '2026-12-13', '2026-12-20', '2026-12-27'];
	const every = (name: string, extra: Partial<Person> = {}) =>
		person(name, { maxPerMonth: '5', ...extra });
	const pair = (over: Partial<DraftInput> = {}) =>
		input({
			names,
			people: names.map((n) => every(n)),
			training: names.map((n) => trained(n, { pro: 'Trained' })),
			rows: sundays.map((d) => row(d, { contSound: '', contPro: '' })),
			...over
		});
	const sound = (i: DraftInput) =>
		draftPlan(i)
			.filter((s) => s.slot === 'contSound')
			.map((s) => s.pick!.name);

	it('alternates the jobs of two people trained on the same two', () => {
		expect(sound(pair())).toEqual(['Pat', 'Sam', 'Pat', 'Sam']);
		const plan = draftPlan(pair());
		for (const d of sundays) {
			const on = plan.filter((s) => s.date === d).map((s) => s.pick!.name);
			expect(on.sort()).toEqual(['Pat', 'Sam']);
		}
	});

	it('counts the jobs already on the rota', () => {
		const rows = [
			row('2026-11-15', { contSound: 'Pat', contPro: 'Sam' }),
			row('2026-12-06', { contSound: '', contPro: '' })
		];
		expect(sound(pair({ rows }))).toEqual(['Sam']);
	});

	it('never trades someone off their favourite job', () => {
		const people = [every('Sam'), every('Pat', prefs({ fav: 'Sound' }))];
		expect(sound(pair({ people }))).toEqual(['Pat', 'Pat', 'Pat', 'Pat']);
	});

	it('never moves a name already on the rota', () => {
		const rows = [
			row('2026-11-15', { contPro: 'Sam' }),
			row('2026-12-06', { contSound: 'Pat', contPro: '' })
		];
		const plan = draftPlan(pair({ rows }));
		expect(plan.map((s) => [s.slot, s.pick!.name])).toEqual([['contPro', 'Sam']]);
	});
});

describe('a last Sunday on the rota', () => {
	it('suggests a leaver up to and including that day, and never after', () => {
		const i = input({
			names: ['Sam'],
			people: [person('Sam', { until: '2026-12-13' })],
			rows: ['2026-12-06', '2026-12-13', '2026-12-20'].map((d) => row(d, OPEN))
		});
		expect(picks(i)).toEqual(['Sam', 'Sam', null]);
		expect(draftPlan(i)[2].gap).toContain('has finished on the rota by then');
	});
});
