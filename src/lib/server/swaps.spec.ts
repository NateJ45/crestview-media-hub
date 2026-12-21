// The swap state machine over the real migrations (node:sqlite) and the fixture rota
// (placeholder names) seeded into the hub, which answers every write; nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { tradeProblem } from '#lib/swaps.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { hubAvAction } from './av-rota';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';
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
import { dayCell, setJob } from './av-cells.testutil.js';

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
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

const refresh = async () => {
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
};
/** The hub answers every write. `env` can carry a database that misbehaves at one moment. */
function hubDeps(dbForWrites: D1Database = db) {
	const deps: EditDeps = { db, env: { DB: dbForWrites }, refresh };
	return { deps };
}

/** What the hub's Schedule says now for one cell. */
const cell = (id: string, col = 'cont_sound') => dayCell(db.raw, id, col);
const writes = () =>
	db.raw
		.prepare(
			`SELECT who, row_key, old_value, new_value FROM av_history
			 WHERE source = 'hub' AND field = 'cont_sound' ORDER BY id`
		)
		.all()
		.map((r) => ({ ...r })) as {
		who: string;
		row_key: string;
		old_value: string;
		new_value: string;
	}[];
/** A change in the hub that the page's copy has not caught up with (no refresh). */
async function movedInHub(id: string, slot: 'contSound', value: string) {
	expect(await hubAvAction(db, { action: 'setSlot', by: 'Josh', id, slot, value })).toMatchObject({
		ok: true
	});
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
		const { deps } = hubDeps();
		await confirm(db, 'Morgan', '2026-11-29', TODAY, 'app');
		const id = await agreed();
		expect(writes()).toEqual([]);
		const [item] = await swapsForAdmin(db, TODAY, NOW);
		expect(item.title).toBe('Lee and Morgan agreed to swap Contemporary Sound, Dec 6 and Nov 29');
		expect(item.problem).toBe('');

		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.ok).toBe(true);
		expect(writes()).toEqual([
			{ who: 'Nathan', row_key: '2026-12-06', old_value: 'Lee', new_value: 'Morgan' },
			{ who: 'Nathan', row_key: '2026-11-29', old_value: 'Morgan', new_value: 'Lee' }
		]);
		expect(cell('2026-12-06')).toBe('Morgan');
		expect(cell('2026-11-29')).toBe('Lee');
		expect(await statusOf(id)).toBe('done');
		// Both are asked again.
		expect(await confirmationsFor(db, ['2026-11-29', '2026-12-06'])).toEqual([]);
		// A second tap writes nothing more.
		expect((await approveSwap(deps, 'Nathan', id, TODAY, NOW)).ok).toBe(false);
		expect(writes()).toHaveLength(2);
	});

	it('puts the first job back when the second is refused', async () => {
		const { deps } = hubDeps();
		const id = await agreed();
		// Someone fills Morgan's seat in the hub before the page's copy catches up.
		await movedInHub('2026-11-29', 'contSound', 'Casey');
		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.ok).toBe(false);
		// The first write went through and was put back, expecting what it had written.
		const mine = writes().filter((w) => w.who === 'Nathan');
		expect(mine).toEqual([
			{ who: 'Nathan', row_key: '2026-12-06', old_value: 'Lee', new_value: 'Morgan' },
			{ who: 'Nathan', row_key: '2026-12-06', old_value: 'Morgan', new_value: 'Lee' }
		]);
		expect(cell('2026-12-06')).toBe('Lee');
		expect(cell('2026-11-29')).toBe('Casey');
		expect(await statusOf(id)).toBe('stale');
		// Both of them can see it.
		for (const name of ['Lee', 'Morgan'])
			expect((await swapsOf(db, name, '2026-01-01'))[0].status).toBe('stale');
	});

	it('writes neither when the first is refused', async () => {
		const { deps } = hubDeps();
		const id = await agreed();
		await movedInHub('2026-12-06', 'contSound', 'Casey');
		expect((await approveSwap(deps, 'Nathan', id, TODAY, NOW)).ok).toBe(false);
		expect(writes().filter((w) => w.who === 'Nathan')).toEqual([]);
		expect(cell('2026-11-29')).toBe('Morgan');
		expect(await statusOf(id)).toBe('stale');
	});

	it('says so plainly when half could not be put back', async () => {
		const id = await agreed();
		await movedInHub('2026-11-29', 'contSound', 'Casey');
		// Between the first write and its undo, someone changes the first seat in the hub.
		let updates = 0;
		const meddling = new Proxy(db, {
			get(target, prop, receiver) {
				if (prop !== 'prepare') return Reflect.get(target, prop, receiver);
				return (sql: string) => {
					if (/^\s*UPDATE av_sundays/.test(sql) && ++updates === 2) {
						setJob(db.raw, '2026-12-06', 'cont_sound', 'Alex', { bumpDay: true });
					}
					return target.prepare(sql);
				};
			}
		}) as typeof db;
		const { deps } = hubDeps(meddling);
		const r = await approveSwap(deps, 'Nathan', id, TODAY, NOW);
		expect(r.ok).toBe(false);
		expect(await statusOf(id)).toBe('half');
		expect((await swapsForAdmin(db, TODAY, NOW))[0].problem).toContain('Check both Sundays');
	});

	it('does not write when the mirror already shows the rota moved', async () => {
		const { deps } = hubDeps();
		const id = await agreed();
		await movedInHub('2026-11-29', 'contSound', 'Casey');
		await refresh();
		expect((await approveSwap(deps, 'Nathan', id, TODAY, NOW)).ok).toBe(false);
		expect(writes().filter((w) => w.who === 'Nathan')).toEqual([]);
		expect(cell('2026-12-06')).toBe('Lee');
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

// Flexible services (docs/REFERENCE.md "Seats"): a seat written `part:job:number` swaps like any
// other.
describe('a swap of an extra seat', () => {
	const EXTRA = 'trad:camera:2';
	const DATE = '2026-12-06';

	it('can be offered, taken by another trained person and approved', async () => {
		const add = { action: 'addSeat', by: 'Josh', id: DATE, part: 'trad', job: 'camera' } as const;
		expect(await hubAvAction(db, add)).toMatchObject({ ok: true });
		const put = { action: 'setSlot', by: 'Josh', id: DATE, slot: EXTRA, value: 'Pat' } as const;
		expect(await hubAvAction(db, put)).toMatchObject({ ok: true });
		await refresh();

		expect((await offerSwap(db, 'Pat', { serviceId: DATE, slot: EXTRA }, TODAY, NOW)).ok).toBe(
			true
		);
		const id = await only();
		const lee = (await offersFor(db, 'Lee', TODAY, NOW)).find((o) => o.swap.id === id);
		expect(lee?.seats).toContainEqual(
			expect.objectContaining({ serviceId: '2026-12-13', slot: 'tradSound' })
		);
		const pick = { wantServiceId: '2026-12-13', wantSlot: 'tradSound' };
		expect((await acceptSwap(db, 'Lee', id, pick, TODAY, NOW)).ok).toBe(true);
		expect(await approveSwap(hubDeps().deps, 'Josh', id, TODAY, NOW)).toMatchObject({ ok: true });
		expect(await statusOf(id)).toBe('done');
		expect(
			db.raw
				.prepare(`SELECT person FROM assignments WHERE service_id = ? AND slot = ?`)
				.get(DATE, EXTRA)
		).toMatchObject({ person: 'Lee' });
		expect(cell('2026-12-13', 'trad_sound')).toBe('Pat');
	});
});

describe('an offer made on the day of the service', () => {
	// Sunday Nov 29, 9:00 in the morning on the church clock (14:00 UTC).
	const SUNDAY = '2026-11-29';
	const MORNING = new Date('2026-11-29T14:00:00.000Z');

	it('lapses later than the moment it was made', async () => {
		const { expiryFor } = await import('./swaps');
		expect(new Date(expiryFor(MORNING, [SUNDAY])).getTime()).toBeGreaterThan(MORNING.getTime());
	});

	it('is still open to be taken a minute after it was posted', async () => {
		// Lee holds Contemporary Sound on Dec 6; Morgan holds it today. Morgan offers it up this morning.
		const r = await offerSwap(
			db,
			'Morgan',
			{
				serviceId: SUNDAY,
				slot: 'contSound',
				asked: 'Lee',
				wantServiceId: '2026-12-06',
				wantSlot: 'contSound'
			},
			SUNDAY,
			MORNING
		);
		expect(r.ok).toBe(true);
		const later = new Date(MORNING.getTime() + 60_000);
		const { expireSwaps } = await import('./swaps');
		await expireSwaps(db, later);
		expect(await statusOf(await only())).toBe('open');
	});
});
