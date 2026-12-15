// The job catalogue (docs/REFERENCE.md "Jobs"): what migration 0220 seeds, each team's writes,
// and that a job is still found by its permanent key after a rename. Placeholder names only.
import { afterEach, describe, expect, it } from 'vitest';
import {
	DEFAULT_JOBS,
	jobArrive,
	jobName,
	jobNamed,
	jobsOfTeam,
	setCatalog
} from '#lib/catalog.js';
import type { Action } from '#lib/rota-types.js';
import { hubCatalogAction, loadCatalog, readCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';

const NOW = new Date('2026-12-14T15:00:00Z');
type Db = ReturnType<typeof memoryD1>;
const run = (db: Db, a: Action) => hubCatalogAction(db, a, NOW);
const jobOf = async (db: Db, key: string) =>
	(await readCatalog(db)).jobs.find((j) => j.key === key)!;
const save = async (db: Db, key: string, more: Record<string, unknown>) => {
	const j = await jobOf(db, key);
	return run(db, {
		action: 'setJob',
		by: 'Sam',
		team: j.team,
		key,
		version: j.version,
		name: j.name,
		...more
	} as Action);
};
const invalid = (words: string) =>
	expect.objectContaining({
		ok: false,
		reason: 'invalid',
		message: expect.stringContaining(words)
	});

afterEach(() => setCatalog(null));

describe('the job catalogue', () => {
	it('seeds the jobs the code had', async () => {
		const jobs = (await readCatalog(memoryD1())).jobs;
		const sort = (list: readonly { key: string }[]) =>
			[...list].sort((a, b) => a.key.localeCompare(b.key));
		expect(sort(jobs)).toEqual(sort(DEFAULT_JOBS));
	});

	it('renames a job everywhere its key or old word is asked for, with history', async () => {
		const db = memoryD1();
		expect(await save(db, 'pro', { name: 'Slides', arriveMinutes: 20 })).toMatchObject({
			ok: true
		});
		expect(jobName('ProPresenter')).toBe('Slides');
		expect(jobName('pp')).toBe('Slides');
		expect(jobArrive('ProPresenter')).toBe(20);
		expect(jobNamed('slides')).toBe('pro');
		expect(jobNamed('ProPresenter')).toBe('pro');
		expect(
			db.raw.prepare(`SELECT who, job_key, field, old_value, new_value FROM job_history`).all()
		).toHaveLength(2);
	});

	it('refuses a taken name, another job’s word and a stale form', async () => {
		const db = memoryD1();
		expect(await save(db, 'sound', { name: 'camera' })).toEqual(invalid('already a job'));
		expect(await save(db, 'sound', { name: 'cam' })).toEqual(invalid('another job'));
		expect(await save(db, 'sound', { name: 'A, B' })).toEqual(invalid('letters or numbers'));
		await save(db, 'sound', { name: 'Audio' });
		expect(
			await run(db, {
				action: 'setJob',
				by: 'Sam',
				team: 'av',
				key: 'sound',
				version: 1,
				name: 'Mixing'
			})
		).toMatchObject({ ok: false, reason: 'stale' });
	});

	it('lets a first job take a palette colour and icon, keeps its whole-day rule, and stops it', async () => {
		const db = memoryD1();
		await save(db, 'sound', { name: 'Audio', hue: 'pp', icon: 'music' });
		expect(await jobOf(db, 'sound')).toMatchObject({ hue: 'pp', icon: 'music', dayWide: false });
		await save(db, 'photo', { name: 'Photo', hue: 'video', icon: 'image', dayWide: false });
		expect(await jobOf(db, 'photo')).toMatchObject({ hue: 'video', icon: 'image', dayWide: true });
		// Only the team's own palette: never another team's colour, red, green or a hex value.
		for (const hue of ['photo', 'red', 'green', '#ff0000'])
			expect(await save(db, 'camera', { name: 'Camera', hue })).toEqual(invalid('colour'));
		expect(await save(db, 'camera', { name: 'Camera', icon: 'skull' })).toEqual(invalid('icon'));
		expect(
			await run(db, { action: 'retireJob', by: 'Sam', team: 'av', key: 'sound', retired: true })
		).toMatchObject({ ok: true });
		expect(await jobOf(db, 'sound')).toMatchObject({ retired: true, retiredOn: '2026-12-14' });
		await run(db, { action: 'retireJob', by: 'Sam', team: 'av', key: 'sound', retired: false });
		expect(await jobOf(db, 'sound')).toMatchObject({ retired: false, retiredOn: '' });
	});

	it('adds, orders, stops and brings back a team’s own job', async () => {
		const db = memoryD1();
		expect(
			await run(db, { action: 'addJob', by: 'Sam', team: 'av', name: 'Projector' })
		).toMatchObject({ ok: true });
		const key = jobNamed('Projector')!;
		await run(db, { action: 'moveJob', by: 'Sam', team: 'av', key, dir: -1 });
		await loadCatalog(db);
		expect(jobsOfTeam('av').map((j) => j.name)).toEqual([
			'Sound',
			'ProPresenter',
			'Stream',
			'Projector',
			'Camera'
		]);
		await run(db, { action: 'retireJob', by: 'Sam', team: 'av', key, retired: true });
		expect(jobsOfTeam('av').some((j) => j.key === key)).toBe(false);
		expect(jobName(key)).toBe('Projector');
		await run(db, { action: 'retireJob', by: 'Sam', team: 'av', key, retired: false });
		expect(jobsOfTeam('av').some((j) => j.key === key)).toBe(true);
	});

	it('never changes another team’s job', async () => {
		const db = memoryD1();
		for (const a of [
			{ action: 'setJob', by: 'Sam', team: 'creative', key: 'sound', version: 1, name: 'X' },
			{ action: 'moveJob', by: 'Sam', team: 'creative', key: 'sound', dir: 1 },
			{ action: 'retireJob', by: 'Sam', team: 'creative', key: 'sound', retired: true }
		] as Action[])
			await run(db, a);
		expect(await jobOf(db, 'sound')).toMatchObject({ name: 'Sound', version: 1, retired: false });
		expect(await run(db, { action: 'addJob', by: 'Sam', team: 'worship', name: 'Flute' })).toEqual(
			invalid('no job list')
		);
	});
});
