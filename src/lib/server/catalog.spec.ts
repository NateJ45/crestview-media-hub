// Places and services (docs/REFERENCE.md "Places and services"): the writes, what a rename
// carries with it, a special service's own place, and that a service is still found by its
// permanent key. Placeholder names only.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import {
	activePlaces,
	roomFor,
	roomOf,
	serviceName,
	serviceNamed,
	setCatalog
} from '#lib/catalog.js';
import { slotTeam } from '#lib/slots.js';
import { servicesLabel } from '#lib/roster-edit.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { jobWords, serviceTime } from '#lib/team.js';
import { hubAvAction, overlayAv, readAv, seedAv } from './av-rota';
import { hubCatalogAction, loadCatalog, readCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { callAction } from './sheet';

const NOW = new Date('2026-12-08T15:00:00Z');
// `callAction` reads the clock itself, and the services made here are dated 2026-12-31.
beforeAll(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: NOW });
});
afterAll(() => {
	vi.useRealTimers();
});
const snap = () => structuredClone(fixture) as Snapshot;
type Db = ReturnType<typeof memoryD1>;
const run = (db: Db, a: Action) => hubCatalogAction(db, a, NOW);
const history = (db: Db) =>
	(
		db.raw
			.prepare(`SELECT who, area, field, old_value, new_value FROM catalogue_history ORDER BY id`)
			.all() as Record<string, string | null>[]
	).map((r) => ({ ...r }));
const trad = async (db: Db) => (await readCatalog(db)).types.find((t) => t.key === 'trad')!;
const rename = async (db: Db, name: string) =>
	run(db, {
		action: 'setServiceType',
		by: 'Sam',
		key: 'trad',
		version: (await trad(db)).version,
		name,
		placeId: 'main',
		streamed: true
	});

afterEach(() => setCatalog(null));

describe('what the migration seeds', () => {
	it('is the two rooms and the two services as the code had them', async () => {
		const cat = await loadCatalog(memoryD1());
		expect(cat.places.map((p) => p.name)).toEqual(['Main Sanctuary', 'Middle Sanctuary']);
		expect(cat.types.map((t) => [t.key, t.name, t.placeId, t.streamed])).toEqual([
			['trad', 'Traditional', 'main', true],
			['cont', 'Contemporary', 'middle', false]
		]);
	});

	it('a failed read keeps the last one read, never going back to the code default', async () => {
		const read = await loadCatalog(memoryD1());
		const own = { ...read, jobs: [...read.jobs, { ...read.jobs[0], key: 'door', team: 'xyz' }] };
		setCatalog(own);
		const broken = {
			prepare: () => {
				throw new Error('D1 is down');
			}
		} as unknown as D1Database;
		const log = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect((await loadCatalog(broken)).jobs.at(-1)?.key).toBe('door');
		expect(slotTeam('day:door:1')).toBe('xyz');
		setCatalog(null);
		await loadCatalog(broken);
		// Nothing read at all: the job is nobody's, never AV's.
		expect(slotTeam('day:door:1')).toBe('?');
		expect(slotTeam('tradCamera')).toBe('av');
		log.mockRestore();
	});

	it('keeps the code default when the read fails', async () => {
		const cat = await loadCatalog(undefined);
		expect(cat.types).toHaveLength(2);
		expect(roomOf('Contemporary')).toBe('Middle Sanctuary');
	});
});

describe('places', () => {
	it('adds, reorders, retires and brings back, with a history row each time', async () => {
		const db = memoryD1();
		expect(await run(db, { action: 'addPlace', by: 'Sam', name: ' Fellowship  Hall ' })).toEqual({
			ok: true,
			version: 'hub'
		});
		const id = activePlaces()[2].id;
		expect(activePlaces()[2].name).toBe('Fellowship Hall');
		await run(db, { action: 'movePlace', by: 'Sam', id, dir: -1 });
		expect(activePlaces().map((p) => p.name)).toEqual([
			'Main Sanctuary',
			'Fellowship Hall',
			'Middle Sanctuary'
		]);
		await run(db, { action: 'retirePlace', by: 'Sam', id, retired: true });
		expect(activePlaces()).toHaveLength(2);
		// Never deleted: an older row still names it.
		expect((await readCatalog(db)).places).toHaveLength(3);
		expect(await run(db, { action: 'addPlace', by: 'Sam', name: 'fellowship hall' })).toMatchObject(
			{ ok: false, message: expect.stringContaining('Bring it back') }
		);
		await run(db, { action: 'retirePlace', by: 'Sam', id, retired: false });
		expect(activePlaces()).toHaveLength(3);
		expect(history(db).map((h) => h.field)).toEqual(['added', 'moved', 'retired', 'retired']);
	});

	it('will not retire a place a service meets in', async () => {
		const db = memoryD1();
		expect(
			await run(db, { action: 'retirePlace', by: 'Sam', id: 'main', retired: true })
		).toMatchObject({ ok: false, reason: 'invalid' });
	});

	it('carries a new name to the kit and the library in that room', async () => {
		const db = memoryD1();
		db.raw.exec(
			`INSERT INTO gear_maps (id, name, room, width, height, created_by, created_at, updated_by, updated_at)
			 VALUES ('m', 'Booth', 'Main Sanctuary', 1, 1, 'Sam', 'x', 'Sam', 'x')`
		);
		expect(
			await run(db, {
				action: 'renamePlace',
				by: 'Sam',
				id: 'main',
				name: 'Sanctuary',
				expected: 'Main Sanctuary'
			})
		).toMatchObject({ ok: true });
		expect(db.raw.prepare(`SELECT room FROM gear_maps`).get()).toMatchObject({
			room: 'Sanctuary'
		});
		expect(roomOf('Traditional')).toBe('Sanctuary');
		expect(
			await run(db, {
				action: 'renamePlace',
				by: 'Sam',
				id: 'main',
				name: 'Hall',
				expected: 'Main Sanctuary'
			})
		).toMatchObject({ ok: false, reason: 'stale', current: 'Sanctuary' });
	});
});

describe('renaming a service', () => {
	it('changes the words everywhere and nothing that finds the service', async () => {
		const db = memoryD1();
		await seedAv(db, snap(), new Date('2026-12-01T00:00:00Z'));
		expect(await rename(db, 'Classic')).toMatchObject({ ok: true });
		expect(serviceName('Traditional')).toBe('Classic');
		expect(serviceNamed('CLASSIC order of worship')).toBe('Traditional');
		expect(serviceNamed('Traditional order')).toBe('Traditional');
		expect(jobWords([{ role: 'Sound', service: 'Traditional' }])).toBe('Sound, Classic');
		expect(servicesLabel('Traditional')).toBe('Classic only');
		expect(servicesLabel('Contemporary, Traditional backup')).toBe(
			'Mainly Contemporary, Classic only in an emergency'
		);

		const before = snap();
		const after = overlayAv(snap(), await readAv(db), '2026-12-08');
		expect(after.setup.services.map((s) => s.name)).toEqual(['Classic', 'Contemporary']);
		expect(serviceTime(after.setup, 'Traditional', '2026-12-13')).toBe(
			serviceTime(before.setup, 'Traditional', '2026-12-13')
		);
		expect(serviceTime(after.setup, 'Traditional', '2026-12-13')).not.toBeNull();
	});

	it('refuses the other service’s name, and a form opened before someone else saved', async () => {
		const db = memoryD1();
		expect(await rename(db, 'contemporary')).toMatchObject({ ok: false, reason: 'invalid' });
		const version = (await trad(db)).version;
		await rename(db, 'Classic');
		expect(
			await run(db, {
				action: 'setServiceType',
				by: 'Sam',
				key: 'trad',
				version,
				name: 'Organ',
				placeId: 'main',
				streamed: true
			})
		).toMatchObject({ ok: false, reason: 'stale', current: 'Classic' });
	});
});

describe('a special service’s place', () => {
	const special = {
		action: 'addSpecialService' as const,
		by: 'Sam',
		date: '2026-12-31',
		name: 'Watch night',
		times: '7 pm',
		type: 'trad' as const
	};
	const row = async (db: Db) =>
		overlayAv(snap(), await readAv(db), '2026-12-08').services.find((s) =>
			s.note.startsWith('Watch night')
		)!;
	const ready = async () => {
		const db = memoryD1();
		await seedAv(db, snap(), new Date('2026-12-01T00:00:00Z'));
		return db;
	};

	it('is the borrowed service’s room unless one is picked or typed', async () => {
		const db = await ready();
		await hubAvAction(db, special, NOW);
		expect(roomFor('Traditional', await row(db))).toBe('Main Sanctuary');
	});

	it('keeps a saved place by id, so a rename follows', async () => {
		const db = await ready();
		await run(db, { action: 'addPlace', by: 'Sam', name: 'Chapel' });
		const id = activePlaces()[2].id;
		expect(await hubAvAction(db, { ...special, place: id }, NOW)).toMatchObject({ ok: true });
		await run(db, { action: 'renamePlace', by: 'Sam', id, name: 'Little Chapel' });
		expect(roomFor('Traditional', await row(db))).toBe('Little Chapel');
	});

	it('keeps typed words, and reaches the mirror', async () => {
		const db = await ready();
		await callAction({ DB: db } as never, { ...special, placeOther: 'The lawn' });
		const r = await row(db);
		expect(roomFor('Traditional', r)).toBe('The lawn');
		expect(r.placeId).toBeUndefined();
	});

	it('refuses a place that is not in the list', async () => {
		const db = await ready();
		expect(await hubAvAction(db, { ...special, place: 'nowhere' }, NOW)).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
	});
});
