// The events rota on the church's job lists and places (flexible services step 8), over the real
// migrations. Placeholder names only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalog, setCatalog } from '#lib/catalog.js';
import {
	cleanEventInput,
	eventRoleDrafts,
	timeField,
	typeRoles,
	type EventInput
} from '#lib/events.js';
import type { Action } from '#lib/rota-types.js';
import { hubCatalogAction, loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { assignPlace, copyEvent, getEvent, saveEvent, takePlace, trainedJobs } from './events';

const NOW = new Date('2026-12-14T15:00:00Z');
const TODAY = '2026-12-14';
let db: ReturnType<typeof memoryD1>;

const run = async (a: Action) => {
	const r = await hubCatalogAction(db, a, NOW);
	await loadCatalog(db);
	return r;
};
const input = (over: Partial<EventInput> = {}): EventInput => ({
	team: 'av',
	title: 'Carol night',
	date: '2026-12-24',
	start: '18:00',
	endTime: null,
	place: '',
	notes: '',
	roles: [{ id: '', name: 'Camera', needs: 5, jobKey: 'camera' }],
	...over
});
async function add(over: Partial<EventInput> = {}) {
	const r = await saveEvent(db, null, input(over), 'Jordan');
	if (!r.ok) throw new Error(r.problem);
	return r.event;
}
const projector = async () => {
	await run({ action: 'addJob', by: 'Sam', team: 'av', name: 'Projector' });
	return catalog().jobs.find((j) => j.name === 'Projector')!.key;
};
function form(fields: [string, string][]) {
	const f = new FormData();
	for (const [k, v] of fields) f.append(k, v);
	return f;
}
const base: [string, string][] = [
	['team', 'av'],
	['title', 'Carol night'],
	['date', '2026-12-24'],
	['start', '18:00']
];

beforeEach(async () => {
	db = memoryD1();
	await loadCatalog(db);
});
afterEach(() => setCatalog(null));

describe('jobs from the team lists', () => {
	it('takes a job added in the hub, and only someone trained in it may take it', async () => {
		const key = await projector();
		const e = await add({ roles: [{ id: '', name: 'Projector', needs: 1, jobKey: key }] });
		expect(e.roles[0].jobKey).toBe(key);
		const role = e.roles[0].id;
		expect(await takePlace(db, e.id, role, 'Sam', TODAY)).toEqual({
			ok: false,
			reason: 'trained'
		});
		db.raw
			.prepare(
				`INSERT INTO job_marks (job, name, value, changed_at, changed_by) VALUES (?, 'Sam', 'Trained', '', '')`
			)
			.run(key);
		expect(await trainedJobs(db, 'Sam')).toEqual([key]);
		expect((await takePlace(db, e.id, role, 'Sam', TODAY)).ok).toBe(true);
	});

	it('reads a role stored before the change, which only has job_key', async () => {
		const e = await add();
		db.raw.prepare(`UPDATE event_roles SET job = NULL`).run();
		expect((await getEvent(db, e.id))!.roles[0].jobKey).toBe('camera');
	});

	it('forgets the job when it is taken off a role', async () => {
		const e = await add();
		const role = { id: e.roles[0].id, name: 'Camera', needs: 5, jobKey: null };
		await saveEvent(db, e.id, input({ roles: [role] }), 'Jordan');
		expect((await getEvent(db, e.id))!.roles[0].jobKey).toBeNull();
	});

	it('renames upcoming roles with the job, not past ones or a chosen name', async () => {
		const next = await add();
		const past = await add({ date: '2026-12-01' });
		const chosen = await add({
			roles: [{ id: '', name: 'Second camera', needs: 1, jobKey: 'camera' }]
		});
		const version = catalog().jobs.find((j) => j.key === 'camera')!.version;
		await run({
			action: 'setJob',
			by: 'Sam',
			team: 'av',
			key: 'camera',
			version,
			name: 'Video camera'
		} as Action);
		const names = await Promise.all(
			[next, past, chosen].map(async (e) => (await getEvent(db, e.id))!.roles[0].name)
		);
		expect(names).toEqual(['Video camera', 'Camera', 'Second camera']);
	});

	it('refuses a job that is not on any list', () => {
		const c = cleanEventInput(
			form([...base, ['roleId', ''], ['roleName', 'X'], ['roleNeeds', '1'], ['roleJob', 'nope']]),
			['av']
		);
		expect(c).toEqual({ ok: false, problem: 'role-job' });
	});

	it('never lowers a number under the people on it', async () => {
		const e = await add();
		const role = e.roles[0];
		await assignPlace(db, e.id, role.id, 'Sam', 'Jordan', TODAY);
		await assignPlace(db, e.id, role.id, 'Pat', 'Jordan', TODAY);
		const keep = (needs: number) =>
			saveEvent(
				db,
				e.id,
				input({ roles: [{ id: role.id, name: 'Camera', needs, jobKey: 'camera' }] }),
				'Jordan'
			);
		expect(await keep(1)).toEqual({ ok: false, problem: 'role-over' });
		expect((await keep(2)).ok).toBe(true);
	});
});

describe('places', () => {
	it('reads a saved place by its id and follows a rename', async () => {
		const c = cleanEventInput(form([...base, ['placeId', 'main']]), ['av']);
		if (!c.ok) throw new Error(c.problem);
		expect(c.input).toMatchObject({ placeId: 'main', place: 'Main Sanctuary' });
		const e = await add({ placeId: 'main', place: 'Main Sanctuary' });
		const old = await add({ place: 'Main Sanctuary' });
		await run({ action: 'renamePlace', by: 'Sam', id: 'main', name: 'Big room' });
		for (const ev of [e, old]) expect((await getEvent(db, ev.id))!.place).toBe('Big room');
	});

	it('keeps somewhere else as typed, and refuses a place that does not exist', () => {
		const other = cleanEventInput(form([...base, ['placeId', 'other'], ['place', 'The park']]), [
			'av'
		]);
		expect(other.ok && other.input).toMatchObject({ placeId: '', place: 'The park' });
		expect(cleanEventInput(form([...base, ['placeId', 'gone']]), ['av'])).toEqual({
			ok: false,
			problem: 'place'
		});
	});

	it('will not retire a place a coming event is in', async () => {
		await run({ action: 'addPlace', by: 'Sam', name: 'Fellowship Hall' });
		const id = catalog().places.find((p) => p.name === 'Fellowship Hall')!.id;
		await add({ placeId: id, place: 'Fellowship Hall' });
		const r = await run({ action: 'retirePlace', by: 'Sam', id, retired: true });
		expect(r).toMatchObject({ ok: false, message: expect.stringContaining('Carol night') });
	});

	it('copies the place, jobs and counts, never people', async () => {
		const e = await add({ placeId: 'middle', place: 'Middle Sanctuary' });
		await assignPlace(db, e.id, e.roles[0].id, 'Sam', 'Jordan', TODAY);
		const r = await copyEvent(db, e.id, '2026-12-31', 'Jordan');
		if (!r.ok) throw new Error(r.problem);
		expect(r.event).toMatchObject({ placeId: 'middle', draft: true });
		expect(r.event.roles[0]).toMatchObject({ needs: 5, jobKey: 'camera', places: [] });
	});
});

describe('starting from something', () => {
	it('takes a service type’s jobs and counts', () => {
		expect(typeRoles(catalog(), 'cont', '2026-12-24')).toEqual([
			{ name: 'Sound', needs: 1, jobKey: 'sound' },
			{ name: 'ProPresenter', needs: 1, jobKey: 'pro' }
		]);
	});

	it('unties a job that is no longer used', async () => {
		const key = await projector();
		await run({ action: 'retireJob', by: 'Sam', team: 'av', key, retired: true });
		expect(eventRoleDrafts(catalog(), [{ name: 'Projector', needs: 2, jobKey: key }])).toEqual([
			{ name: 'Projector', needs: 2, jobKey: null }
		]);
	});

	it('reads the church clock into a time field', () => {
		expect(timeField('9:30')).toBe('09:30');
		expect(timeField('1:00')).toBe('13:00');
		expect(timeField('17:00')).toBe('17:00');
		expect(timeField(null)).toBe('');
	});
});
