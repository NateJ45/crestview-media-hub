// The pull without the Sheet (rota master plan A9): once the hub holds both rotas, the pull starts
// from the mirror (`snapshotFromMirror`) and never fetches. Placeholder names only.
import { describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, servicesInRange, snapshotFromMirror, upsertSnapshot } from './db';
import { callAction } from './sheet';
import { syncFromSheet } from './sync';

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

const env = (db: Db, extra: Record<string, string> = {}) => ({
	DB: db,
	SHEET_SECRET: 's'.repeat(64),
	SHEET_URL: 'https://script.example/exec',
	...extra
});
const BOTH = { AV_IN_HUB: 'on', CREATIVE_IN_HUB: 'on' };
const serves = (s: () => Snapshot) =>
	vi.fn(
		async () =>
			new Response(JSON.stringify(s()), { headers: { 'content-type': 'application/json' } })
	) as unknown as typeof fetch;

/** A hub that has taken over: one pull while the Sheet was the master, one with both switches on. */
async function hubTookOver() {
	const db = memoryD1();
	await syncFromSheet(env(db), { fetcher: serves(snap) });
	const first = await syncFromSheet(env(db, BOTH), { fetcher: serves(snap) });
	expect(first.from).toBe('sheet');
	return db;
}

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

describe('the pull once the hub holds both rotas', () => {
	it('never fetches the Sheet, and changes nothing when the hub has not moved', async () => {
		const db = await hubTookOver();
		const before = await snapshotFromMirror(db);
		const fetcher = vi.fn() as unknown as typeof fetch;
		const r = await syncFromSheet(env(db, BOTH), { fetcher });
		expect(fetcher).not.toHaveBeenCalled();
		expect(r).toMatchObject({ from: 'hub', changed: false });
		expect(await snapshotFromMirror(db)).toEqual(before);
	});

	it('a hub edit reaches the mirror without the Sheet', async () => {
		const db = await hubTookOver();
		const fetcher = vi.fn() as unknown as typeof fetch;
		const e = env(db, BOTH);
		const [svc] = await servicesInRange(db, '2026-11-22', '2026-11-22');
		expect(
			await callAction(
				e,
				{
					action: 'setNote',
					by: 'Sam',
					id: svc.id,
					value: 'Bring the spare lead',
					expected: svc.note
				},
				fetcher
			)
		).toMatchObject({ ok: true });
		const r = await syncFromSheet(e, { fetcher });
		expect(fetcher).not.toHaveBeenCalled();
		expect(r).toMatchObject({ from: 'hub', changed: true });
		const [after] = await servicesInRange(db, '2026-11-22', '2026-11-22');
		expect(after.note).toBe('Bring the spare lead');
		expect((await listPeople(db)).map((p) => p.rota)).toEqual(snap().people.map((p) => p.rota));
	});

	it('fetches the Sheet while one switch is off, before the draft is in, or with SHEET_PULL on', async () => {
		const db = await hubTookOver();
		for (const extra of <Record<string, string>[]>[
			{ AV_IN_HUB: 'on' },
			{ CREATIVE_IN_HUB: 'on' },
			{ ...BOTH, SHEET_PULL: 'on' }
		]) {
			const fetcher = serves(snap);
			expect((await syncFromSheet(env(db, extra), { fetcher })).from).toBe('sheet');
			expect(fetcher).toHaveBeenCalledTimes(1);
		}
		db.raw.exec(`DELETE FROM av_draft_meta`);
		const fetcher = serves(snap);
		await syncFromSheet(env(db, BOTH), { fetcher });
		expect(fetcher).toHaveBeenCalledTimes(1);
	});

	it('a fresh hub with both switches on still starts from the Sheet', async () => {
		const db = memoryD1();
		const fetcher = serves(snap);
		expect((await syncFromSheet(env(db, BOTH), { fetcher })).from).toBe('sheet');
		expect(fetcher).toHaveBeenCalledTimes(1);
	});
});
