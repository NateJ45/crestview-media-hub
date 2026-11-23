// People profiles over the real migrations with the placeholder fixture snapshot.
import { beforeEach, describe, expect, it } from 'vitest';
import snapshot from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { findPerson, peopleList, profileData } from './people-profile';
import { tickSelf } from './training-paths';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, snapshot as unknown as Snapshot);
});

describe('people profiles', () => {
	it('finds a person by rota name in any case, or nobody', async () => {
		const people = (snapshot as unknown as Snapshot).people;
		const first = people[0];
		expect(findPerson(people, first.rota.toUpperCase())?.rota).toBe(first.rota);
		expect(findPerson(people, 'Nobody At All')).toBeNull();
		expect(await profileData(db, 'Nobody At All', '2026-11-22')).toBeNull();
	});

	it('builds a profile with a path per job, levels from the Training tab and ticks', async () => {
		const sam = (snapshot as unknown as Snapshot).people.find((p) => p.status === 'On rota')!;
		await tickSelf(db, sam.rota, 'sound', 'start-guide', true);
		const p = (await profileData(db, sam.rota, '2026-11-22'))!;
		expect(p.person.rota).toBe(sam.rota);
		expect(p.paths.map((x) => x.job)).toEqual([
			'camera',
			'sound',
			'pro',
			'stream',
			'photo',
			'video'
		]);
		const sound = p.paths.find((x) => x.job === 'sound')!;
		expect(sound.done).toBe(1);
		expect(sound.steps.find((s) => s.id === 'start-guide')?.mark?.doneBy).toBe(sam.rota);
		expect(sound.nextId).toBe('start-video');
		expect(p.confirm.weeks).toBe(12);
		expect(p.sundays.length).toBeGreaterThan(0);
	});

	it('lists only people on rota, sorted, with per-job progress', async () => {
		const list = await peopleList(db);
		const names = list.map((p) => p.rota);
		expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
		for (const p of list) expect(p.jobs).toHaveLength(6);
	});
});
