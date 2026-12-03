// The swap state machine over the real migrations (node:sqlite) and the fixture rota
// (placeholder names). The Sheet is a fake that records what it was sent; nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { tradeProblem } from '#lib/swaps.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import type { EditDeps } from './admin-actions';
import { confirm, confirmationsFor } from './confirmations';
import {
	acceptSwap,
	approveSwap,
	declineSwap,
	getSwap,
	offerSwap,
	offersFor,
	refuseSwap,
	reopenSwap,
	REOPEN_WINDOW_MS,
	swapFacts,
	swapsForAdmin,
	swapsOf,
	withdrawSwap
} from './swaps';

const TODAY = '2026-11-21';
const NOW = new Date('2026-11-21T15:00:00.000Z');
// Lee holds Contemporary Sound on Dec 6; Morgan holds it on Nov 29. Both may do Sound.
const GIVE = { serviceId: '2026-12-06', slot: 'contSound' } as const;
const ASK = {
	...GIVE,
	asked: 'Morgan',
	wantServiceId: '2026-11-29',
	wantSlot: 'contSound'
};
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

/** Replies in order; the last one repeats. 'throw' = the call never answers. */
function fakeSheet(...replies: unknown[]) {
	const sent: Extract<Action, { action: 'setSlot' }>[] = [];
	const queue = replies.length ? replies : [{ ok: true, version: 'v2' }];
	const fetcher = (async (_url: string, init: RequestInit) => {
		const body = JSON.parse(String(init.body)) as { payload: string };
		sent.push(JSON.parse(body.payload));
		const reply = queue.length > 1 ? queue.shift() : queue[0];
		if (reply === 'throw') throw new Error('timed out');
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

const only = async () => (await db.prepare(`SELECT id FROM swaps`).first<{ id: string }>())!.id;
const statusOf = async (id: string) => (await getSwap(db, id))!.status;

async function agreed() {
	expect((await offerSwap(db, 'Lee', ASK, TODAY, NOW)).ok).toBe(true);
	const id = await only();
	expect((await acceptSwap(db, 'Morgan', id, {}, TODAY, NOW)).ok).toBe(true);
	return id;
}

describe('the rules', () => {
	it('refuses someone who is not trained or training for the job', async () => {
		const facts = await swapFacts(db, TODAY, NOW);
		// Jordan is not trained on Sound.
		expect(
			tradeProblem(
				facts,
				{ person: 'Lee', ...GIVE },
				{ person: 'Jordan', serviceId: '2026-11-29', slot: 'tradSound' }
			)
		).toBe('training');
	});

	it('refuses a trade that would put someone in two places in one service', async () => {
		const facts = await swapFacts(db, TODAY, NOW);
		// Morgan does Photo (both services) on Dec 13, so cannot also take Sound that day.
		expect(
			tradeProblem(
				facts,
				{ person: 'Lee', serviceId: '2026-12-13', slot: 'tradSound' },
				{ person: 'Morgan', serviceId: '2026-11-29', slot: 'contSound' }
			)
		).toBe('two-places');
	});

	it('refuses a seat that no longer says what was asked', async () => {
		const facts = await swapFacts(db, TODAY, NOW);
		expect(
			tradeProblem(
				facts,
				{ person: 'Lee', serviceId: '2026-11-29', slot: 'contSound' },
				{ person: 'Morgan', serviceId: '2026-12-06', slot: 'tradSound' }
			)
		).toBe('moved');
	});
});

describe('offer, answer, approve', () => {
	it('changes nothing until a leader approves, then writes both with expected', async () => {
		const { deps, sent } = fakeSheet();
		await confirm(db, 'Morgan', '2026-11-29', TODAY, 'app');
		const id = await agreed();
		expect(sent).toEqual([]);
		const [item] = await swapsForAdmin(db, TODAY, NOW);
		expect(item.title).toBe('Lee and Morgan agreed to swap Contemporary Sound, Dec 6 and Nov 29');
		expect(item.problem).toBe('');

		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.ok).toBe(true);
		expect(sent).toMatchObject([
			{
				action: 'setSlot',
				by: 'Nathan',
				id: '2026-12-06',
				slot: 'contSound',
				value: 'Morgan',
				expected: 'Lee'
			},
			{
				action: 'setSlot',
				by: 'Nathan',
				id: '2026-11-29',
				slot: 'contSound',
				value: 'Lee',
				expected: 'Morgan'
			}
		]);
		expect(await statusOf(id)).toBe('done');
		// Both are asked again.
		expect(await confirmationsFor(db, ['2026-11-29', '2026-12-06'])).toEqual([]);
		// A second tap writes nothing more.
		expect((await approveSwap(deps, 'Nathan', id, TODAY, NOW)).ok).toBe(false);
		expect(sent).toHaveLength(2);
	});

	it('puts the first job back when the second is refused', async () => {
		const stale = { ok: false, reason: 'stale', current: 'Robin' };
		const ok = { ok: true, version: 'v2' };
		const { deps, sent } = fakeSheet(ok, stale, ok);
		const id = await agreed();
		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.ok).toBe(false);
		expect(sent).toHaveLength(3);
		expect(sent[2]).toMatchObject({ id: '2026-12-06', value: 'Lee', expected: 'Morgan' });
		expect(await statusOf(id)).toBe('stale');
		// Both of them can see it.
		for (const name of ['Lee', 'Morgan'])
			expect((await swapsOf(db, name, '2026-01-01'))[0].status).toBe('stale');
	});

	it('writes neither when the first is refused', async () => {
		const { deps, sent } = fakeSheet({ ok: false, reason: 'stale', current: 'Robin' });
		const id = await agreed();
		expect((await approveSwap(deps, 'Nathan', id, TODAY, NOW)).ok).toBe(false);
		expect(sent).toHaveLength(1);
		expect(await statusOf(id)).toBe('stale');
	});

	it('restores a call that never answered and stays ready to try again', async () => {
		const ok = { ok: true, version: 'v2' };
		const notWritten = { ok: false, reason: 'stale', current: 'Morgan' };
		const { deps, sent } = fakeSheet(ok, 'throw', notWritten, ok);
		const id = await agreed();
		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.message).toContain('nothing was changed');
		expect(sent).toHaveLength(4);
		expect(await statusOf(id)).toBe('agreed');
	});

	it('says so plainly when half could not be put back', async () => {
		const ok = { ok: true, version: 'v2' };
		const busy = { ok: false, reason: 'locked' };
		const { deps } = fakeSheet(ok, busy, busy);
		const id = await agreed();
		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.ok).toBe(false);
		expect(await statusOf(id)).toBe('half');
		expect((await swapsForAdmin(db, TODAY, NOW))[0].problem).toContain('Check both Sundays');
	});

	it('does not write when the mirror already shows the rota moved', async () => {
		const { deps, sent } = fakeSheet();
		const id = await agreed();
		const snap = structuredClone(fixture) as Snapshot;
		snap.services.find((s) => s.id === '2026-11-29')!.slots.contSound = 'Robin';
		await upsertSnapshot(db, snap);
		expect((await approveSwap(deps, 'Nathan', id, TODAY, NOW)).ok).toBe(false);
		expect(sent).toEqual([]);
		expect(await statusOf(id)).toBe('stale');
	});

	it('lets a leader keep the rota as it was', async () => {
		const id = await agreed();
		expect((await refuseSwap(db, 'Nathan', id, NOW)).ok).toBe(true);
		expect(await statusOf(id)).toBe('refused');
	});

	it('brings a kept swap back, for the same leader, inside two minutes only', async () => {
		const id = await agreed();
		await refuseSwap(db, 'Nathan', id, NOW);
		const at = (ms: number) => new Date(NOW.getTime() + ms);
		// Another leader cannot undo it, and nothing changes.
		expect((await reopenSwap(db, 'Jordan', id, at(30_000))).ok).toBe(false);
		expect(await statusOf(id)).toBe('refused');
		// Too late.
		expect((await reopenSwap(db, 'Nathan', id, at(REOPEN_WINDOW_MS + 1000))).ok).toBe(false);
		expect(await statusOf(id)).toBe('refused');
		// In time: it waits for an answer again, and a second press does nothing.
		expect((await reopenSwap(db, 'Nathan', id, at(60_000))).ok).toBe(true);
		expect(await statusOf(id)).toBe('agreed');
		expect((await reopenSwap(db, 'Nathan', id, at(61_000))).ok).toBe(false);
		const s = await getSwap(db, id);
		expect(s?.decidedAt).toBeNull();
		expect(s?.outcome).toBe('');
	});

	it('does not bring back a swap that has lapsed, or one that was never kept', async () => {
		const id = await agreed();
		expect((await reopenSwap(db, 'Nathan', id, NOW)).ok).toBe(false);
		await refuseSwap(db, 'Nathan', id, NOW);
		await db
			.prepare(`UPDATE swaps SET expires_at = ? WHERE id = ?`)
			.bind(NOW.toISOString(), id)
			.run();
		expect((await reopenSwap(db, 'Nathan', id, new Date(NOW.getTime() + 1000))).ok).toBe(false);
		expect(await statusOf(id)).toBe('refused');
	});
});

describe('limits', () => {
	it('keeps one live swap per job', async () => {
		await offerSwap(db, 'Lee', ASK, TODAY, NOW);
		expect((await offerSwap(db, 'Lee', GIVE, TODAY, NOW)).ok).toBe(false);
	});

	it('lets only the person asked answer, and a no ends it', async () => {
		await offerSwap(db, 'Lee', ASK, TODAY, NOW);
		const id = await only();
		expect((await acceptSwap(db, 'Robin', id, {}, TODAY, NOW)).ok).toBe(false);
		expect((await declineSwap(db, 'Morgan', id, NOW)).ok).toBe(true);
		expect(await statusOf(id)).toBe('declined');
	});

	it('only offers your own job', async () => {
		expect((await offerSwap(db, 'Sam', ASK, TODAY, NOW)).ok).toBe(false);
	});

	it('lets either side step back before approval', async () => {
		const id = await agreed();
		expect((await withdrawSwap(db, 'Robin', id, NOW)).ok).toBe(false);
		expect((await withdrawSwap(db, 'Morgan', id, NOW)).ok).toBe(true);
		expect(await statusOf(id)).toBe('withdrawn');
	});

	it('expires, and the row stays', async () => {
		await offerSwap(db, 'Lee', ASK, TODAY, NOW);
		const id = await only();
		const later = new Date('2026-11-30T15:00:00.000Z');
		expect(await offersFor(db, 'Morgan', '2026-11-30', later)).toEqual([]);
		expect(await statusOf(id)).toBe('expired');
	});

	it('shows an open offer to those with something to give, until they pass', async () => {
		expect((await offerSwap(db, 'Lee', GIVE, TODAY, NOW)).ok).toBe(true);
		const id = await only();
		const [mine] = await offersFor(db, 'Morgan', TODAY, NOW);
		expect(mine.seats.length).toBeGreaterThan(0);
		expect(await offersFor(db, 'Jordan', TODAY, NOW)).toEqual([]);
		await declineSwap(db, 'Morgan', id, NOW);
		expect(await offersFor(db, 'Morgan', TODAY, NOW)).toEqual([]);
		expect(await statusOf(id)).toBe('open');
		const [robin] = await offersFor(db, 'Robin', TODAY, NOW);
		if (robin) {
			const seat = robin.seats[0];
			const r = await acceptSwap(
				db,
				'Robin',
				id,
				{ wantServiceId: seat.serviceId, wantSlot: seat.slot },
				TODAY,
				NOW
			);
			expect(r.ok).toBe(true);
		}
	});
});
