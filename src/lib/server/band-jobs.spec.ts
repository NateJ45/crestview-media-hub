// The band's seats as the Worship team's jobs (docs/FLEXIBLE-SERVICES-PLAN.md step 9): what
// migration 0231 copies from the old positions table, the writes, and that no Sunday rota list
// ever sees them. Placeholder names only.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_POSITIONS, bandNumbersOf, usualBandNeed } from '#lib/band.js';
import { setCatalog } from '#lib/catalog.js';
import type { Action } from '#lib/rota-types.js';
import { listPositions } from './band-rota';
import { hubCatalogAction, readCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';

const NOW = new Date('2026-12-14T15:00:00Z');
type Db = ReturnType<typeof memoryD1>;
const run = (db: Db, a: Action) => hubCatalogAction(db, a, NOW);
const bandJob = async (db: Db, key: string) =>
	(await readCatalog(db)).bandJobs!.find((j) => j.key === key)!;

afterEach(() => setCatalog(null));

describe('migration 0231', () => {
	it('starts with the built-in seats, the same as before', async () => {
		expect(await listPositions(memoryD1())).toEqual(DEFAULT_POSITIONS);
	});

	it('keeps what leaders renamed, moved, put away and added', () => {
		const raw = new DatabaseSync(':memory:');
		const dir = join(process.cwd(), 'migrations');
		const files = readdirSync(dir).sort();
		const sql = (f: string) => readFileSync(join(dir, f), 'utf8');
		for (const f of files.filter((f) => f < '0231')) raw.exec(sql(f));
		raw.exec(`INSERT INTO band_positions (id, name, kind, sort, archived_at, updated_at, updated_by)
			VALUES ('keys', 'Keys', 'instrument', 5, NULL, 't', 'Pat'),
				('organ', 'Organ', 'instrument', 90, '2026-12-10', 't', 'Pat'),
				('cello', 'Cello', 'instrument', 110, NULL, 't', 'Pat')`);
		raw.exec(sql(files.find((f) => f.startsWith('0231'))!));
		const rows = raw
			.prepare(`SELECT key, name, part, sort, retired_at FROM jobs WHERE team = 'worship'`)
			.all() as { key: string; name: string; sort: number; retired_at: string | null }[];
		expect(rows).toHaveLength(DEFAULT_POSITIONS.length + 1);
		const of = (key: string) => rows.find((r) => r.key === key)!;
		expect(of('keys')).toMatchObject({ name: 'Keys', sort: 5, retired_at: null });
		expect(of('organ').retired_at).toBe('2026-12-10');
		expect(of('cello')).toMatchObject({ name: 'Cello', part: 'instrument', sort: 110 });
	});
});

describe('the Worship job list', () => {
	it('is kept apart from the Sunday rota', async () => {
		const db = memoryD1();
		const cat = await readCatalog(db);
		expect(cat.jobs.some((j) => j.team === 'worship')).toBe(false);
		expect(cat.bandJobs).toHaveLength(DEFAULT_POSITIONS.length);
		// A band seat is not a job anyone can be given, or learn, on the Sunday rota.
		expect(
			await run(db, {
				action: 'retireJob',
				by: 'Sam',
				team: 'av',
				key: 'drums',
				retired: true
			})
		).toMatchObject({ ok: false, reason: 'not_found' });
	});

	it('adds, renames, reorders, stops and brings back', async () => {
		const db = memoryD1();
		const add = { action: 'addJob', by: 'Sam', team: 'worship' } as const;
		expect(await run(db, { ...add, name: 'Cello', part: 'instrument' })).toMatchObject({
			ok: true
		});
		expect(await run(db, { ...add, name: 'cello', part: 'instrument' })).toMatchObject({
			ok: false,
			reason: 'invalid'
		});
		expect(await run(db, { ...add, name: 'Harp', part: 'nope' })).toMatchObject({ ok: false });
		const keys = await bandJob(db, 'keys');
		await run(db, {
			action: 'setJob',
			by: 'Sam',
			team: 'worship',
			key: 'keys',
			version: keys.version,
			name: 'Piano & keys'
		});
		await run(db, { action: 'moveJob', by: 'Sam', team: 'worship', key: 'lead-vocal', dir: -1 });
		const list = await listPositions(db);
		expect(list.slice(0, 2).map((p) => p.id)).toEqual(['lead-vocal', 'leader']);
		expect(list.find((p) => p.id === 'keys')?.name).toBe('Piano & keys');
		expect(list.at(-1)?.name).toBe('Cello');
		const retire = { action: 'retireJob', by: 'Sam', team: 'worship', key: 'drums' } as const;
		expect(await run(db, { ...retire, retired: true })).toMatchObject({ ok: true });
		expect((await listPositions(db)).some((p) => p.id === 'drums')).toBe(false);
		expect(await run(db, { ...retire, retired: false })).toMatchObject({ ok: true });
		expect((await listPositions(db)).some((p) => p.id === 'drums')).toBe(true);
	});
});

describe('the band on the service types (migration 0232)', () => {
	const counts = { action: 'setTypeJobs', by: 'Sam', team: 'worship' } as const;

	it('copies what was stored per kind of service', () => {
		const raw = new DatabaseSync(':memory:');
		const dir = join(process.cwd(), 'migrations');
		const files = readdirSync(dir).sort();
		const sql = (f: string) => readFileSync(join(dir, f), 'utf8');
		for (const f of files.filter((f) => f < '0232')) raw.exec(sql(f));
		raw.exec(`INSERT INTO band_templates (kind, position_id, needed, optional, archived_at,
			updated_at, updated_by) VALUES ('trad', 'organ', 1, 0, NULL, 't', 'Pat'),
			('cont', 'keys', 2, 1, NULL, 't', 'Pat')`);
		raw.exec(sql(files.find((f) => f.startsWith('0232'))!));
		const rows = raw
			.prepare(
				`SELECT type, job, need, optional FROM type_jobs WHERE job IN
				(SELECT key FROM jobs WHERE team = 'worship') ORDER BY type, job`
			)
			.all();
		// Contemporary was saved, so it keeps what was saved and no built-in seats.
		expect(rows).toEqual([
			{ type: 'cont', job: 'keys', need: 2, optional: 1 },
			{ type: 'trad', job: 'organ', need: 1, optional: 0 }
		]);
	});

	it('changes a service from a date on, or one date only, and never touches the Sunday rota', async () => {
		const db = memoryD1();
		const cat = await readCatalog(db);
		expect(cat.typeJobs.some((x) => x.job === 'drums')).toBe(false);
		expect(
			await run(db, {
				...counts,
				type: 'cont',
				counts: { drums: 2 },
				expected: { drums: 1 },
				scope: 'later',
				date: '2027-01-03'
			})
		).toMatchObject({ ok: true });
		expect(
			await run(db, {
				...counts,
				type: 'cont',
				counts: { bass: 0 },
				expected: { bass: 1 },
				scope: 'date',
				date: '2027-01-10'
			})
		).toMatchObject({ ok: true });
		const numbers = bandNumbersOf(await readCatalog(db));
		expect(usualBandNeed(numbers, 'cont', 'drums', '2026-12-27')).toBe(1);
		expect(usualBandNeed(numbers, 'cont', 'drums', '2027-01-03')).toBe(2);
		expect(numbers.dated).toEqual([
			{ type: 'cont', positionId: 'bass', date: '2027-01-10', needed: 0 }
		]);
		// A date's own numbers can be put back.
		expect(
			await run(db, {
				action: 'putBack',
				by: 'Sam',
				type: 'cont',
				date: '2027-01-10',
				teams: ['worship']
			})
		).toMatchObject({ ok: true });
		expect((await readCatalog(db)).bandDated).toEqual([]);
	});

	it('refuses a number somebody else changed, and marks a seat as nice to have', async () => {
		const db = memoryD1();
		expect(
			await run(db, { ...counts, type: 'special', counts: { keys: 1 }, expected: { keys: 3 } })
		).toMatchObject({ ok: false });
		expect(
			await run(db, {
				...counts,
				type: 'special',
				counts: { keys: 1 },
				expected: { keys: 0 },
				optional: { keys: true }
			})
		).toMatchObject({ ok: true });
		expect((await readCatalog(db)).bandTypeJobs).toContainEqual({
			type: 'special',
			job: 'keys',
			need: 1,
			optional: true
		});
	});
});
