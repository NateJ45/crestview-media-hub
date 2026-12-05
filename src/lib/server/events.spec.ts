// The events rota over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import {
	cleanEventInput,
	crewWords,
	eventViews,
	manageableTeams,
	mayManageEvent,
	openWords,
	readableTeams,
	type EventInput
} from '#lib/events.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	assignPlace,
	getEvent,
	giveBack,
	listEvents,
	myUpcomingEvents,
	saveEvent,
	setEventStatus,
	takePlace,
	unassignPlace
} from './events';

const TODAY = '2026-12-03';
let db: ReturnType<typeof memoryD1>;

const input = (over: Partial<EventInput> = {}): EventInput => ({
	team: 'av',
	title: 'Christmas Eve',
	date: '2026-12-24',
	start: '18:00',
	endTime: '19:30',
	place: 'Sanctuary',
	notes: '',
	roles: [
		{ id: '', name: 'Sound', needs: 1, jobKey: 'sound' },
		{ id: '', name: 'Camera', needs: 2, jobKey: null }
	],
	...over
});

async function add(over: Partial<EventInput> = {}) {
	const r = await saveEvent(db, null, input(over), 'Jordan');
	if (!r.ok) throw new Error(r.problem);
	return r.event;
}

function trained(name: string, sound: string) {
	db.raw
		.prepare(
			`INSERT INTO training (name, camera, sound, pro, stream, note, sort) VALUES (?, '', ?, '', '', '', 0)`
		)
		.run(name, sound);
}

function form(fields: [string, string][]) {
	const f = new FormData();
	for (const [k, v] of fields) f.append(k, v);
	return f;
}

beforeEach(() => {
	db = memoryD1();
});

describe('who may manage and read', () => {
	const coord: AnyRole[] = ['coordinator'];
	const creativeLead: AnyRole[] = ['volunteer', 'creative:lead', 'creative:member'];
	const avMember: AnyRole[] = ['volunteer', 'av:member'];

	it('leaders manage every team, a lead only their own, AV only leaders', () => {
		expect(mayManageEvent(coord, 'av')).toBe(true);
		expect(mayManageEvent(coord, 'worship')).toBe(true);
		expect(mayManageEvent(creativeLead, 'creative')).toBe(true);
		expect(mayManageEvent(creativeLead, 'worship')).toBe(false);
		expect(mayManageEvent(creativeLead, 'av')).toBe(false);
		expect(mayManageEvent(avMember, 'av')).toBe(false);
	});

	it('Youth social is offered only while the setting is on', () => {
		expect(manageableTeams(coord, false)).not.toContain('youth');
		expect(manageableTeams(coord, true)).toContain('youth');
	});

	it('a reader sees only the teams they are on', () => {
		expect(readableTeams(avMember, true)).toEqual(['av']);
		expect(readableTeams(creativeLead, true)).toEqual(['creative']);
		expect(readableTeams(['volunteer'], true)).toEqual([]);
		expect(readableTeams(coord, false)).toEqual(['av', 'creative', 'worship']);
	});
});

describe('the form', () => {
	it('reads roles as parallel lists and skips blank lines', () => {
		const r = cleanEventInput(
			form([
				['team', 'worship'],
				['title', '  Carol  service '],
				['date', '2026-12-20'],
				['start', '17:00'],
				['roleId', ''],
				['roleName', 'Keys'],
				['roleNeeds', '1'],
				['roleJob', ''],
				['roleId', ''],
				['roleName', ''],
				['roleNeeds', '1'],
				['roleJob', '']
			]),
			['worship']
		);
		expect(r.ok && r.input.title).toBe('Carol service');
		expect(r.ok && r.input.roles).toEqual([{ id: '', name: 'Keys', needs: 1, jobKey: null }]);
	});

	it('refuses a team the person may not choose and a made-up job', () => {
		const base: [string, string][] = [
			['title', 'Wedding'],
			['date', '2026-12-12'],
			['start', '13:00']
		];
		expect(cleanEventInput(form([['team', 'av'], ...base]), ['creative'])).toEqual({
			ok: false,
			problem: 'team'
		});
		expect(
			cleanEventInput(
				form([
					['team', 'creative'],
					...base,
					['roleId', ''],
					['roleName', 'Drone'],
					['roleNeeds', '1'],
					['roleJob', 'drone']
				]),
				['creative']
			)
		).toEqual({ ok: false, problem: 'role-job' });
	});
});

describe('events in D1', () => {
	it('saves an event with its roles in order, and edits keep role ids', async () => {
		const e = await add();
		expect(e.roles.map((r) => r.name)).toEqual(['Sound', 'Camera']);
		expect(crewWords(e)).toBe('0 of 3 filled');
		const [sound, camera] = e.roles;
		const r = await saveEvent(
			db,
			e.id,
			input({
				roles: [
					{ id: camera.id, name: 'Camera', needs: 1, jobKey: null },
					{ id: sound.id, name: 'Sound', needs: 1, jobKey: 'sound' },
					{ id: '', name: 'Lights', needs: 1, jobKey: null }
				]
			}),
			'Jordan'
		);
		expect(r.ok && r.event.roles.map((x) => [x.id, x.name])).toEqual([
			[camera.id, 'Camera'],
			[sound.id, 'Sound'],
			[expect.any(String), 'Lights']
		]);
	});

	it('never drops a role somebody holds a place on', async () => {
		const e = await add();
		await assignPlace(db, e.id, e.roles[1].id, 'Sam Example', 'Jordan', TODAY);
		const r = await saveEvent(db, e.id, input({ roles: [{ ...e.roles[0] }] }), 'Jordan');
		expect(r).toEqual({ ok: false, problem: 'role-filled' });
	});

	it('archives, never deletes, and lists only what is asked', async () => {
		const a = await add({ team: 'av' });
		await add({ team: 'worship', title: 'Band night' });
		expect((await listEvents(db, { teams: ['worship'] })).map((e) => e.title)).toEqual([
			'Band night'
		]);
		expect(await setEventStatus(db, a.id, 'archived', 'Jordan')).toBe(true);
		expect((await listEvents(db)).map((e) => e.id)).not.toContain(a.id);
		expect((await listEvents(db, { includeArchived: true })).length).toBe(2);
		expect(await getEvent(db, a.id)).not.toBeNull();
	});
});

describe('taking a place', () => {
	it('fills only open places, one per person per event', async () => {
		const e = await add();
		const camera = e.roles[1].id;
		expect((await takePlace(db, e.id, camera, 'Sam Example', TODAY)).ok).toBe(true);
		expect(await takePlace(db, e.id, camera, 'Sam Example', TODAY)).toEqual({
			ok: false,
			reason: 'already'
		});
		expect((await takePlace(db, e.id, camera, 'Pat Example', TODAY)).ok).toBe(true);
		expect(await takePlace(db, e.id, camera, 'Jo Example', TODAY)).toEqual({
			ok: false,
			reason: 'full'
		});
		const after = (await getEvent(db, e.id))!;
		expect(openWords(after)).toBe('1 place open');
	});

	it('cannot overfill even when the preflight is skipped by a race', async () => {
		const e = await add({ roles: [{ id: '', name: 'Camera', needs: 1, jobKey: null }] });
		const role = e.roles[0].id;
		const [a, b] = await Promise.all([
			takePlace(db, e.id, role, 'Sam Example', TODAY),
			takePlace(db, e.id, role, 'Pat Example', TODAY)
		]);
		expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
		const n = db.raw
			.prepare(
				`SELECT COUNT(*) AS n FROM event_assignments WHERE role_id = ? AND archived_at IS NULL`
			)
			.get(role) as { n: number };
		expect(n.n).toBe(1);
	});

	it('one person taking two roles at once lands in only one of them', async () => {
		const e = await add({
			roles: [
				{ id: '', name: 'Camera', needs: 2, jobKey: null },
				{ id: '', name: 'Lights', needs: 2, jobKey: null }
			]
		});
		const [a, b] = await Promise.all([
			takePlace(db, e.id, e.roles[0].id, 'Sam Example', TODAY),
			takePlace(db, e.id, e.roles[1].id, 'Sam Example', TODAY)
		]);
		expect([a.ok, b.ok].filter(Boolean).length).toBe(1);
		const loser = a.ok ? b : a;
		expect(loser).toEqual({ ok: false, reason: 'already' });
		const n = db.raw
			.prepare(
				`SELECT COUNT(*) AS n FROM event_assignments WHERE event_id = ? AND person = ? AND archived_at IS NULL`
			)
			.get(e.id, 'Sam Example') as { n: number };
		expect(n.n).toBe(1);
	});

	it('a role tied to a job needs the person Trained in it; a lead may still put a learner in', async () => {
		const e = await add();
		const sound = e.roles[0].id;
		trained('Sam Example', 'Training');
		trained('Pat Example', 'Trained');
		expect(await takePlace(db, e.id, sound, 'Sam Example', TODAY)).toEqual({
			ok: false,
			reason: 'trained'
		});
		expect((await assignPlace(db, e.id, sound, 'Sam Example', 'Jordan', TODAY)).ok).toBe(true);
		const other = await add({ title: 'Funeral' });
		expect((await takePlace(db, other.id, other.roles[0].id, 'Pat Example', TODAY)).ok).toBe(true);
	});

	it('refuses past and archived events', async () => {
		const past = await add({ date: '2026-11-01' });
		expect(await takePlace(db, past.id, past.roles[1].id, 'Sam Example', TODAY)).toEqual({
			ok: false,
			reason: 'past'
		});
		const e = await add();
		await setEventStatus(db, e.id, 'archived', 'Jordan');
		expect(await takePlace(db, e.id, e.roles[1].id, 'Sam Example', TODAY)).toEqual({
			ok: false,
			reason: 'closed'
		});
	});

	it('giving back and taking off archive the row', async () => {
		const e = await add();
		await takePlace(db, e.id, e.roles[1].id, 'Sam Example', TODAY);
		expect(await giveBack(db, e.id, 'Sam Example', TODAY)).toBe(true);
		expect(await giveBack(db, e.id, 'Sam Example', TODAY)).toBe(false);
		const r = await assignPlace(db, e.id, e.roles[1].id, 'Pat Example', 'Jordan', TODAY);
		const place = r.ok ? r.event.roles[1].places[0].id : '';
		expect(await unassignPlace(db, e.id, place, 'Jordan')).toBe(true);
		const rows = db.raw.prepare(`SELECT archived_at FROM event_assignments`).all() as {
			archived_at: string | null;
		}[];
		expect(rows.length).toBe(2);
		expect(rows.every((x) => x.archived_at)).toBe(true);
	});

	it('the audit log keeps ids, never a name', async () => {
		const e = await add();
		await takePlace(db, e.id, e.roles[1].id, 'Sam Example', TODAY);
		await assignPlace(db, e.id, e.roles[1].id, 'Pat Example', 'Jordan', TODAY);
		const details = (
			db.raw.prepare(`SELECT detail FROM audit WHERE action LIKE 'event.%'`).all() as {
				detail: string;
			}[]
		).map((r) => r.detail);
		expect(details.length).toBe(3);
		for (const d of details) {
			expect(d).not.toContain('Example');
			expect(d).not.toContain('Christmas');
		}
	});
});

describe('views and my events', () => {
	it('splits Upcoming, Mine and Past, and lists the person’s own roles', async () => {
		const ahead = await add();
		const past = await add({ date: '2026-11-20', title: 'Youth night' });
		await takePlace(db, ahead.id, ahead.roles[1].id, 'Sam Example', TODAY);
		const v = eventViews(await listEvents(db), 'Sam Example', TODAY);
		expect(v.upcoming.map((e) => e.id)).toEqual([ahead.id]);
		expect(v.mine.map((e) => e.id)).toEqual([ahead.id]);
		expect(v.past.map((e) => e.id)).toEqual([past.id]);
		const mine = await myUpcomingEvents(db, 'Sam Example', TODAY);
		expect(mine.map((m) => [m.event.id, m.roles])).toEqual([[ahead.id, ['Camera']]]);
		expect(await myUpcomingEvents(db, '', TODAY)).toEqual([]);
	});
});
