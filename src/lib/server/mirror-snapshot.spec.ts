// The pull without the Sheet (rota master plan A9): the pull starts from the mirror
// (`snapshotFromMirror`) and never fetches. Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, servicesInRange, snapshotFromMirror, upsertSnapshot } from './db';
import { callAction } from './sheet';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';

type Db = ReturnType<typeof memoryD1>;

const snap = () => {
	const s = structuredClone(fixture) as Snapshot;
	s.draftMeta = {
		filledAt: '2026-11-08T20:19:32.643Z',
		until: '2027-02-28',
		open: [{ day: 'Sun 24 Jan', service: 'Traditional', job: 'Camera', why: 'Nobody free' }]
	};
	s.people[0].guardian = 'Jordan';
	s.people[1].getsRota = false;
	s.people[2].creativeRota = true;
	return s;
};

describe('snapshotFromMirror', () => {
	it('is null before the first pull', async () => {
		expect(await snapshotFromMirror(memoryD1())).toBeNull();
	});

	it('reads back exactly what upsertSnapshot wrote, so writing it again changes nothing', async () => {
		const db = memoryD1();
		const s = snap();
		await upsertSnapshot(db, s);
		const back = (await snapshotFromMirror(db))!;
		expect(back).toEqual(s);
		await upsertSnapshot(db, back);
		expect(await snapshotFromMirror(db)).toEqual(back);
	});

	it('keeps a Sheet with no Photo and Video columns as it was', async () => {
		const db = memoryD1();
		const s = snap();
		delete s.creativeSlots;
		delete s.trainingJobs;
		delete s.draftMeta;
		for (const x of [...s.services, ...s.draft]) {
			delete x.slots.photo;
			delete x.slots.video;
		}
		for (const t of s.training) {
			delete t.photo;
			delete t.video;
		}
		await upsertSnapshot(db, s);
		expect(await snapshotFromMirror(db)).toEqual(s);
	});
});

describe('the pull from the hub', () => {
	it('changes nothing when the hub has not moved', async () => {
		const db = memoryD1();
		await seedRota(db, snap());
		const before = await snapshotFromMirror(db);
		const r = await refreshMirror({ DB: db });
		expect(r).toMatchObject({ changed: false });
		expect(await snapshotFromMirror(db)).toEqual(before);
	});

	it('a hub edit reaches the mirror', async () => {
		const db = memoryD1();
		await seedRota(db, snap());
		const e = { DB: db };
		const [svc] = await servicesInRange(db, '2026-11-22', '2026-11-22');
		expect(
			await callAction(e, {
				action: 'setNote',
				by: 'Sam',
				id: svc.id,
				value: 'Bring the spare lead',
				expected: svc.note
			})
		).toMatchObject({ ok: true });
		const r = await refreshMirror(e);
		expect(r).toMatchObject({ changed: true });
		const [after] = await servicesInRange(db, '2026-11-22', '2026-11-22');
		expect(after.note).toBe('Bring the spare lead');
		expect((await listPeople(db)).map((p) => p.rota)).toEqual(snap().people.map((p) => p.rota));
	});

	it('an empty database gives { empty: true } unless the fixture seed is on', async () => {
		const bare = await refreshMirror({ DB: memoryD1() });
		expect(bare).toMatchObject({ empty: true, changed: false });
		const db = memoryD1();
		const seeded = await refreshMirror({ DB: db, ROTA_SEED: 'fixture' });
		expect(seeded).toMatchObject({ changed: true });
		expect(seeded.empty).toBeUndefined();
		expect((await listPeople(db)).length).toBeGreaterThan(0);
		expect(await snapshotFromMirror(db)).not.toBeNull();
	});
});
