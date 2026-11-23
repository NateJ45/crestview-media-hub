// "I can do this" to "Put them in", over the real migrations (node:sqlite) and the fixture rota
// (placeholder names). The Sheet is a fake that records what it was sent; nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import type { EditDeps } from './admin-actions';
import { acceptOffer, offerSlot, offersForAdmin, openJobsFor, withdrawOffer } from './slot-offers';

const TODAY = '2026-11-21';
const T0 = '2026-11-21T15:00:00.000Z';
// Pat is Trained on Camera, free on 29 November, and that row's Traditional Camera is open.
const OPEN = { serviceId: '2026-11-29', slot: 'tradCamera' } as const;
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

function fakeSheet(reply: unknown = { ok: true, version: 'v2' }) {
	const sent: Action[] = [];
	const fetcher = (async (_url: string, init: RequestInit) => {
		const body = JSON.parse(String(init.body)) as { payload: string };
		sent.push(JSON.parse(body.payload) as Action);
		return new Response(JSON.stringify(reply), {
			headers: { 'content-type': 'application/json' }
		});
	}) as unknown as typeof fetch;
	const deps: EditDeps = {
		db,
		env: { SHEET_SECRET: 'test-secret', SHEET_URL: 'https://sheet.example/exec' },
		fetcher,
		refresh: async () => undefined
	};
	return { deps, sent };
}

const status = (id: string) =>
	(db.raw.prepare(`SELECT status, decided_by FROM slot_offers WHERE id = ?`).get(id) as {
		status: string;
		decided_by: string;
	}) ?? null;

async function fill(serviceId: string, slot: string, name: string) {
	const snap = structuredClone(fixture) as Snapshot;
	const row = snap.services.find((s) => s.id === serviceId)!;
	(row.slots as Record<string, string>)[slot] = name;
	await upsertSnapshot(db, snap);
}

describe('open jobs you are trained for', () => {
	it('lists open slots for jobs the Training row says Trained, on free days only', async () => {
		const jobs = await openJobsFor(db, 'Pat', TODAY);
		expect(jobs.map((j) => `${j.serviceId}:${j.slot}`)).toEqual(['2026-11-29:tradCamera']);
		expect(jobs[0]).toMatchObject({ job: 'Camera', service: 'Traditional', offer: null });
	});

	it('leaves out days the person is on or away, and jobs still being learned', async () => {
		// Sam is Trained on Sound and Stream; the one open Sound slot is on a day Sam serves.
		expect(await openJobsFor(db, 'Sam', TODAY)).toEqual([]);
		// Riley is Trained on Sound and free on 3 January.
		const riley = await openJobsFor(db, 'Riley', TODAY);
		expect(riley.map((j) => `${j.serviceId}:${j.slot}`)).toEqual(['2027-01-03:contSound']);
	});

	it('looks eight weeks ahead only', async () => {
		expect(await openJobsFor(db, 'Riley', TODAY, 4)).toEqual([]);
	});

	it('is empty for someone not on the Training tab', async () => {
		expect(await openJobsFor(db, 'Nobody', TODAY)).toEqual([]);
	});
});

describe('offers', () => {
	it('stores one open offer per slot and person, and shows it back', async () => {
		const a = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		expect(a.ok).toBe(true);
		const again = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		expect(again).toMatchObject({ ok: true, message: 'You have already offered.' });
		if (a.ok && again.ok) expect(again.id).toBe(a.id);
		const n = db.raw.prepare(`SELECT COUNT(*) AS n FROM slot_offers`).get() as { n: number };
		expect(n.n).toBe(1);
		const [job] = await openJobsFor(db, 'Pat', TODAY);
		expect(job.offer?.id).toBe(a.ok ? a.id : '');
	});

	it('refuses a job the person is not trained for or a filled one', async () => {
		const notTrained = await offerSlot(
			db,
			'Pat',
			{ serviceId: '2026-12-06', slot: 'tradPro' },
			TODAY
		);
		expect(notTrained.ok).toBe(false);
		await fill(OPEN.serviceId, OPEN.slot, 'Casey');
		const filled = await offerSlot(db, 'Pat', OPEN, TODAY);
		expect(filled).toEqual({ ok: false, message: 'Someone has that job now.' });
		expect(await offerSlot(db, 'Pat', { serviceId: OPEN.serviceId, slot: 'x' }, TODAY)).toEqual(
			expect.objectContaining({ ok: false })
		);
	});

	it('lets only the person who offered take it back, then offer again', async () => {
		const a = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		if (!a.ok) throw new Error(a.message);
		expect((await withdrawOffer(db, 'Sam', a.id)).ok).toBe(false);
		expect(status(a.id).status).toBe('open');
		expect((await withdrawOffer(db, 'Pat', a.id)).ok).toBe(true);
		expect(status(a.id)).toEqual({ status: 'withdrawn', decided_by: 'Pat' });
		expect((await withdrawOffer(db, 'Pat', a.id)).ok).toBe(false);
		const b = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		expect(b.ok && b.id !== a.id).toBe(true);
	});
});

describe('put them in', () => {
	it('shows the offer to coordinators, fills through setSlot with expected blank, marks it accepted', async () => {
		const a = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		if (!a.ok) throw new Error(a.message);
		const list = await offersForAdmin(db, TODAY, T0);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ person: 'Pat', job: 'Camera', date: '2026-11-29' });

		const { deps, sent } = fakeSheet();
		const r = await acceptOffer(deps, 'Jordan', a.id, TODAY, T0);
		expect(r).toEqual({ ok: true, message: 'Pat is on the rota for it now.' });
		expect(sent).toEqual([
			expect.objectContaining({
				action: 'setSlot',
				by: 'Jordan',
				id: OPEN.serviceId,
				slot: OPEN.slot,
				value: 'Pat',
				expected: ''
			})
		]);
		expect(status(a.id)).toEqual({ status: 'accepted', decided_by: 'Jordan' });
		// Accepted offers leave the list; a second press does nothing.
		expect(await offersForAdmin(db, TODAY, T0)).toEqual([]);
		expect((await acceptOffer(deps, 'Jordan', a.id, TODAY, T0)).ok).toBe(false);
		expect(sent).toHaveLength(1);
	});

	it('marks an offer stale when the slot was filled another way, and sends nothing', async () => {
		const a = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		if (!a.ok) throw new Error(a.message);
		await fill(OPEN.serviceId, OPEN.slot, 'Casey');
		const list = await offersForAdmin(db, TODAY, T0);
		expect(list).toEqual([expect.objectContaining({ id: a.id, status: 'stale' })]);
		const { deps, sent } = fakeSheet();
		expect((await acceptOffer(deps, 'Jordan', a.id, TODAY, T0)).ok).toBe(false);
		expect(sent).toEqual([]);
		// A week later the stale one drops off the list.
		expect(await offersForAdmin(db, TODAY, '2026-11-30T15:00:00.000Z')).toEqual([]);
	});

	it('marks it stale when the Sheet says the cell is taken', async () => {
		const a = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		if (!a.ok) throw new Error(a.message);
		const { deps } = fakeSheet({ ok: false, reason: 'stale', current: 'Casey' });
		const r = await acceptOffer(deps, 'Jordan', a.id, TODAY, T0);
		expect(r).toMatchObject({ ok: false, status: 409 });
		expect(status(a.id).status).toBe('stale');
	});
});
