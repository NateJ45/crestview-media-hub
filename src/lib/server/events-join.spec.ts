// The events rota on the church's job lists and places (flexible services step 8), over the real
// migrations. Placeholder names only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalog, setCatalog } from '#lib/catalog.js';
import {
	cleanEventInput,
	eventRoleDrafts,
	eventTeams,
	mayEditEvent,
	teamsWords,
	timeField,
	typeRoles,
	type EventInput
} from '#lib/events.js';
import type { Action } from '#lib/rota-types.js';
import { hubCatalogAction, loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	assignPlace,
	copyEvent,
	getEvent,
	listEvents,
	saveEvent,
	takePlace,
	trainedJobs
} from './events';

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

// Part 2: an event is shared by every team; each team's leaders keep their own jobs on it.
const SHARED: EventInput['roles'] = [
	{ id: '', name: 'Camera', needs: 1, jobKey: 'camera' },
	{ id: '', name: 'Photographer', needs: 1, jobKey: 'photo' }
];
const AV = (t: string) => t === 'av';
const CREATIVE = (t: string) => t === 'creative';

describe('an event shared between teams', () => {
	it('shows on the rota of every team with a job on it', async () => {
		const e = await add({ roles: SHARED });
		expect(eventTeams(e)).toEqual(['av', 'creative']);
		expect(teamsWords(e)).toBe('AV and Creative');
		const creative = await listEvents(db, { teams: ['creative'] });
		expect(creative.map((x) => x.id)).toEqual([e.id]);
		expect(await listEvents(db, { teams: ['worship'] })).toEqual([]);
	});

	it("keeps another team's roles as they are when a leader saves the shared parts", async () => {
		const e = await add({ roles: SHARED });
		const camera = e.roles.find((r) => r.jobKey === 'camera')!;
		// The Creative lead renames the event and posts only their own role.
		const r = await saveEvent(
			db,
			e.id,
			input({
				title: 'Carol evening',
				roles: [{ id: e.roles[1].id, name: 'Photographer', needs: 2, jobKey: 'photo' }]
			}),
			'Sam',
			NOW,
			CREATIVE
		);
		if (!r.ok) throw new Error(r.problem);
		expect(r.event.title).toBe('Carol evening');
		expect(r.event.roles.map((x) => [x.id, x.needs])).toEqual([
			[camera.id, 1],
			[e.roles[1].id, 2]
		]);
	});

	it("refuses to add or change another team's role, or to move the event", async () => {
		const e = await add({ roles: SHARED });
		// A posted change to their role is ignored, not applied.
		const changed = [{ id: e.roles[0].id, name: 'Camera', needs: 3, jobKey: 'camera' }];
		const kept = { id: e.roles[1].id, name: 'Photographer', needs: 1, jobKey: 'photo' };
		const r = await saveEvent(db, e.id, input({ roles: [...changed, kept] }), 'Sam', NOW, CREATIVE);
		expect(r.ok && r.event.roles.map((x) => x.needs)).toEqual([1, 1]);
		const added = [{ id: '', name: 'Stream', needs: 1, jobKey: 'stream' }];
		expect(await saveEvent(db, e.id, input({ roles: added }), 'Sam', NOW, CREATIVE)).toEqual({
			ok: false,
			problem: 'role-team'
		});
		expect(
			await saveEvent(db, e.id, input({ team: 'creative', roles: [] }), 'Sam', NOW, CREATIVE)
		).toEqual({ ok: false, problem: 'not-yours' });
		expect((await getEvent(db, e.id))!.roles).toHaveLength(2);
	});

	it("leaves a draft a draft when the leader saving it isn't the starting team's", async () => {
		const e = await add({ roles: SHARED, draft: true });
		const r = await saveEvent(db, e.id, input({ roles: [] }), 'Sam', NOW, CREATIVE);
		expect(r.ok && r.event.draft).toBe(true);
		const camera = { id: e.roles[0].id, name: 'Camera', needs: 2, jobKey: 'camera' };
		const own = await saveEvent(db, e.id, input({ roles: [camera] }), 'Jordan', NOW, AV);
		expect(own.ok).toBe(true);
	});

	it('lets any leader change the shared parts, but not of Youth social', async () => {
		expect(mayEditEvent(['creative:lead'], 'av')).toBe(true);
		expect(mayEditEvent(['creative:lead'], 'youth')).toBe(false);
		expect(mayEditEvent(['creative:member'], 'av')).toBe(false);
	});
});
