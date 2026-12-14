// Taking an open job ("I'll do it") and its Undo, and old offers still being put in, over the real
// migrations (node:sqlite) and the fixture rota (placeholder names). Nobody is emailed.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { refreshMirror } from './sync';
import type { EditDeps } from './admin-actions';
import { acceptOffer, giveBack, offersForAdmin, openJobsFor, takeSlot } from './slot-offers';
import { offerRow } from './slot-offers.testutil';
import type { Deps } from './team-actions';

const TODAY = '2026-11-21';
const T0 = '2026-11-21T15:00:00.000Z';
// Pat is Trained on Camera, free on 29 November, and that row's Traditional Camera is open.
const OPEN = { serviceId: '2026-11-29', slot: 'tradCamera' } as const;
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

/** The hub answers the write itself; the mirror is rebuilt after it, as the live refresh does. */
function hubDeps() {
	const deps: EditDeps = {
		db,
		env: { DB: db },
		refresh: async () => {
			await refreshMirror({ DB: db }, { force: true, who: 'test' });
		}
	};
	return deps;
}
const holder = () =>
	(
		db.raw
			.prepare(`SELECT trad_camera AS v FROM av_sundays WHERE service_id = ?`)
			.get(OPEN.serviceId) as { v: string }
	).v;

const status = (id: string) =>
	(db.raw.prepare(`SELECT status, decided_by FROM slot_offers WHERE id = ?`).get(id) as {
		status: string;
		decided_by: string;
	}) ?? null;

const take = (): Deps => ({ db, sheet: { DB: db }, refresh: hubDeps().refresh });
const confirmed = () =>
	db.raw
		.prepare(`SELECT slots FROM confirmations WHERE person = 'Pat' AND service_id = ?`)
		.all(OPEN.serviceId);

async function fill(serviceId: string, slot: string, name: string) {
	const snap = structuredClone(fixture) as Snapshot;
	const row = snap.services.find((s) => s.id === serviceId)!;
	(row.slots as Record<string, string>)[slot] = name;
	await seedRota(db, snap);
}

describe('open jobs you are trained for', () => {
	it('lists open slots for jobs the Training row says Trained, on free days only', async () => {
		const jobs = await openJobsFor(db, 'Pat', TODAY);
		expect(jobs.map((j) => `${j.serviceId}:${j.slot}`)).toEqual(['2026-11-29:tradCamera']);
		expect(jobs[0]).toMatchObject({ job: 'Camera', service: 'Traditional' });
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

describe('taking an open job', () => {
	it('puts them on at once, says they will be there, and settles old offers', async () => {
		const own = offerRow(db, 'Pat', OPEN, T0);
		const theirs = offerRow(db, 'Sam', OPEN, T0);
		const r = await takeSlot(take(), 'Pat', OPEN, TODAY);
		expect(r).toMatchObject({ ok: true });
		expect(holder()).toBe('Pat');
		expect(confirmed()).toEqual([{ slots: 'tradCamera' }]);
		expect(status(own).status).toBe('withdrawn');
		expect(status(theirs).status).toBe('stale');
		expect(await openJobsFor(db, 'Pat', TODAY)).toEqual([]);
		// A double tap is not an error.
		expect((await takeSlot(take(), 'Pat', OPEN, TODAY)).ok).toBe(true);
	});

	it('refuses a place filled meanwhile, or one they could not take', async () => {
		expect(await takeSlot(take(), 'Sam', OPEN, TODAY)).toMatchObject({ ok: false });
		expect(
			(await takeSlot(take(), 'Pat', { serviceId: OPEN.serviceId, slot: 'x' }, TODAY)).ok
		).toBe(false);
		// The hub's own row is filled while the mirror still shows it open: the write is refused.
		db.raw
			.prepare(`UPDATE av_sundays SET trad_camera = 'Riley' WHERE service_id = ?`)
			.run(OPEN.serviceId);
		expect(await takeSlot(take(), 'Pat', OPEN, TODAY)).toEqual({
			ok: false,
			message: 'Someone has that job now.'
		});
		expect(holder()).toBe('Riley');
		expect(confirmed()).toEqual([]);
	});

	it('can be undone by the person who took it, for ten minutes', async () => {
		expect((await giveBack(take(), 'Pat', OPEN, TODAY)).ok).toBe(false);
		await takeSlot(take(), 'Pat', OPEN, TODAY);
		expect((await giveBack(take(), 'Sam', OPEN, TODAY)).ok).toBe(false);
		const later = new Date(Date.now() + 11 * 60_000);
		expect((await giveBack(take(), 'Pat', OPEN, TODAY, later)).ok).toBe(false);
		expect(holder()).toBe('Pat');
		expect((await giveBack(take(), 'Pat', OPEN, TODAY)).ok).toBe(true);
		expect(holder()).toBe('');
		expect(confirmed()).toEqual([]);
		expect((await giveBack(take(), 'Pat', OPEN, TODAY)).ok).toBe(false);
	});

	it('does not undo a place a leader has since given to someone else', async () => {
		await takeSlot(take(), 'Pat', OPEN, TODAY);
		db.raw
			.prepare(`UPDATE av_sundays SET trad_camera = 'Riley' WHERE service_id = ?`)
			.run(OPEN.serviceId);
		expect((await giveBack(take(), 'Pat', OPEN, TODAY)).ok).toBe(false);
		expect(holder()).toBe('Riley');
	});
});

describe('put them in', () => {
	it('shows the offer to leaders, fills through setSlot with expected blank, marks it accepted', async () => {
		const a = { id: offerRow(db, 'Pat', OPEN, T0) };
		const list = await offersForAdmin(db, TODAY, T0);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ person: 'Pat', job: 'Camera', date: '2026-11-29' });

		expect(holder()).toBe('');
		const deps = hubDeps();
		const r = await acceptOffer(deps, 'Jordan', a.id, TODAY, T0);
		expect(r).toEqual({ ok: true, message: 'Pat is on the rota for it now.' });
		expect(holder()).toBe('Pat');
		expect(status(a.id)).toEqual({ status: 'accepted', decided_by: 'Jordan' });
		// Accepted offers leave the list; a second press does nothing.
		expect(await offersForAdmin(db, TODAY, T0)).toEqual([]);
		expect((await acceptOffer(deps, 'Jordan', a.id, TODAY, T0)).ok).toBe(false);
		expect(holder()).toBe('Pat');
	});

	it('marks an offer stale when the slot was filled another way, and writes nothing', async () => {
		const a = { id: offerRow(db, 'Pat', OPEN, T0) };
		await fill(OPEN.serviceId, OPEN.slot, 'Casey');
		const list = await offersForAdmin(db, TODAY, T0);
		expect(list).toEqual([expect.objectContaining({ id: a.id, status: 'stale' })]);
		expect((await acceptOffer(hubDeps(), 'Jordan', a.id, TODAY, T0)).ok).toBe(false);
		expect(holder()).toBe('Casey');
		// A week later the stale one drops off the list.
		expect(await offersForAdmin(db, TODAY, '2026-11-30T15:00:00.000Z')).toEqual([]);
	});

	it('marks it stale when the hub says the cell is taken', async () => {
		const a = { id: offerRow(db, 'Pat', OPEN, T0) };
		// Taken in the hub after the mirror was last rebuilt: the guarded write refuses it.
		db.raw.exec(
			`UPDATE av_sundays SET trad_camera = 'Casey' WHERE service_id = '${OPEN.serviceId}'`
		);
		const r = await acceptOffer(hubDeps(), 'Jordan', a.id, TODAY, T0);
		expect(r).toMatchObject({ ok: false, status: 409 });
		expect(status(a.id).status).toBe('stale');
	});
});
