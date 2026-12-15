// Retiring one of the six first jobs (docs/REFERENCE.md "Jobs", "Retiring a job"): its seats leave
// every date after the day it was retired, past dates keep it, nothing stored changes, nobody can
// be put back on it, and "Bring back" puts every seat back with the same people. Placeholder names.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { jobInUse, jobOn, setCatalog } from '#lib/catalog.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { withoutRetiredJobs } from '#lib/job-wording.js';
import { NOT_NEEDED, type Action, type Snapshot } from '#lib/rota-types.js';
import { allSlots, boardSlots, hideRetiredSeats, serviceSlots } from '#lib/slots.js';
import { dayCell } from './av-cells.testutil.js';
import { hubCatalogAction, loadCatalog, readCatalog, upcomingByJob } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { snapshotFromMirror } from './db';
import { seedRota } from './rota-seed.testutil';
import { callAction } from './sheet';
import { refreshMirror } from './sync';

// Retired on Monday 14 December: Sunday 13 December and before keep Camera.
const NOW = new Date('2026-12-14T15:00:00Z');
const snap = () => structuredClone(fixture) as Snapshot;
type Db = ReturnType<typeof memoryD1>;

const retire = (db: Db, key: string, retired: boolean, team = 'av') =>
	hubCatalogAction(db, { action: 'retireJob', by: 'Sam', team, key, retired } as Action, NOW);

async function ready() {
	const db = memoryD1();
	await seedRota(db, snap());
	await refreshMirror({ DB: db });
	return db;
}
const mirror = async (db: Db) => (await snapshotFromMirror(db))!;
const camera = async (db: Db, id: string) =>
	(await mirror(db)).services.find((s) => s.id === id)!.slots.tradCamera;

afterEach(() => setCatalog(null));

describe('retiring one of the first jobs', () => {
	it('takes Camera off every later date, keeps the past and the stored seats, and comes back', async () => {
		const db = await ready();
		expect(await camera(db, '2026-12-20')).toBe('Sam');
		expect(await upcomingByJob(db, '2026-12-14')).toMatchObject({ camera: 4 });

		expect(await retire(db, 'camera', true)).toMatchObject({ ok: true });
		expect((await readCatalog(db)).jobs.find((j) => j.key === 'camera')).toMatchObject({
			retired: true,
			retiredOn: '2026-12-14'
		});
		await refreshMirror({ DB: db });
		await loadCatalog(db);

		// The past keeps it as it was; every later date reads it as not needed, so nothing sees it.
		expect(await camera(db, '2026-12-06')).toBe('Riley');
		for (const id of ['2026-12-20', '2027-01-03', '2027-01-17'])
			expect(await camera(db, id)).toBe(NOT_NEEDED);
		// The rota itself is untouched.
		expect(dayCell(db.raw, '2026-12-20', 'trad_camera')).toBe('Sam');

		const rows = (await mirror(db)).services;
		const of = (id: string) => rows.find((s) => s.id === id)!.slots;
		expect(serviceSlots(of('2026-12-06'))).toContain('tradCamera');
		expect(serviceSlots(of('2026-12-20'))).not.toContain('tradCamera');
		expect(allSlots(of('2026-12-20'))).not.toContain('tradCamera');
		expect(boardSlots(rows.filter((s) => s.date > '2026-12-14'))).not.toContain('tradCamera');
		expect(boardSlots(rows)).toContain('tradCamera');

		// Nobody can be put on it after the day it was retired; clearing is still fine.
		expect(
			await callAction(
				{ DB: db },
				{
					action: 'setSlot',
					by: 'Sam',
					id: '2027-01-03',
					slot: 'tradCamera',
					value: 'Lee',
					expected: 'Morgan'
				}
			)
		).toMatchObject({
			ok: false,
			reason: 'invalid',
			message: expect.stringContaining('no longer')
		});

		expect(await retire(db, 'camera', false)).toMatchObject({ ok: true });
		await refreshMirror({ DB: db });
		expect(await camera(db, '2026-12-20')).toBe('Sam');
		expect(await camera(db, '2027-01-03')).toBe('Morgan');
	});

	it('hides by date, for any job, and leaves a row alone when nothing is retired', () => {
		const jobs = [
			{ key: 'stream', retired: true, retiredOn: '2026-12-14' },
			{ key: 'photo', retired: true, retiredOn: '2026-12-01' }
		] as unknown as Parameters<typeof hideRetiredSeats>[1];
		const rows = [
			{ date: '2026-12-13', slots: { tradStream: 'Sam', photo: 'Casey', 'day:photo:2': 'Lee' } },
			{ date: '2026-12-20', slots: { tradStream: 'Sam', tradSound: 'Pat' } }
		];
		expect(hideRetiredSeats(rows, jobs)).toBe(3);
		expect(rows[0].slots).toEqual({
			tradStream: 'Sam',
			photo: NOT_NEEDED,
			'day:photo:2': NOT_NEEDED
		});
		expect(rows[1].slots).toEqual({ tradStream: NOT_NEEDED, tradSound: 'Pat' });
		expect(hideRetiredSeats(rows, [])).toBe(0);
		expect(jobOn('stream', '2026-12-14', jobs)).toBe(true);
		expect(jobOn('stream', '2026-12-15', jobs)).toBe(false);
		expect(jobOn('sound', '2030-01-01', jobs)).toBe(true);
	});

	it('takes a retired job off the public pages, and puts it back', async () => {
		const db = memoryD1();
		await retire(db, 'camera', true);
		await loadCatalog(db);
		expect(jobInUse('cam')).toBe(false);
		const meta = {
			seo: { title: '', description: '', image: null },
			blocks: [
				{ id: 'a', type: 'jobCards', jobs: [{ key: 'sound' }, { key: 'cam' }] },
				{
					id: 'b',
					type: 'controlRoom',
					jobs: [{ key: 'cam' }],
					stages: [{ label: 'Picture', text: 'x', job: 'cam' }]
				},
				{ id: 'c', type: 'jobPair', columns: [{ job: 'cam' }, { job: 'pp' }] },
				{ id: 'd', type: 'hero', marks: [{ job: 'cam' }] }
			]
		} as unknown as PageMeta;
		const out = withoutRetiredJobs(meta, jobInUse) as unknown as {
			blocks: Record<string, { key?: string; job?: string }[]>[];
		};
		expect(out.blocks[0].jobs).toEqual([{ key: 'sound' }]);
		expect(out.blocks[1].jobs).toEqual([]);
		expect(out.blocks[1].stages[0].job).toBe('');
		expect(out.blocks[2].columns).toEqual([{ job: 'pp' }]);
		expect(out.blocks[3].marks).toEqual([]);
		await retire(db, 'camera', false);
		await loadCatalog(db);
		expect(withoutRetiredJobs(meta, jobInUse)).toBe(meta);
	});
});
