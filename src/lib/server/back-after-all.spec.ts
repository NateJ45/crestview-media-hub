// UI unity wave 2.1, the server side: "I can make it after all", "Handed back", a lapsed yes,
// the facts on a cover ask and an open job, and the stored yes when a leader accepts an offer.
// Over the real migrations (node:sqlite) and the fixture rota (placeholder names). The Sheet is
// a fake that records what it was sent; nobody is emailed by anything here.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import type { EditDeps } from './admin-actions';
import { askableFor } from './admin-data';
import { backAfterAll, backForQueue } from './back-after-all';
import { confirm, confirmationsFor, isConfirmed } from './confirmations';
import { getService, upsertSnapshot } from './db';
import { askToCover, myRequests } from './requests';
import { acceptOffer, offerSlot, openJobsFor } from './slot-offers';
import { cantMakeIt, type Deps } from './team-actions';
import { handedBackFor, loadMySundays } from './team-sundays';

const TODAY = '2026-11-21';
const T0 = '2026-11-21T15:00:00.000Z';
// Pat is on Traditional Sound on 22 November.
const ROW = '2026-11-22';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

function fakeSheet(reply: unknown | ((a: Action) => unknown) = { ok: true, version: 'v2' }) {
	const sent: Action[] = [];
	const fetcher = (async (_url: string, init: RequestInit) => {
		const body = JSON.parse(String(init.body)) as { payload: string };
		const action = JSON.parse(body.payload) as Action;
		sent.push(action);
		return new Response(JSON.stringify(typeof reply === 'function' ? reply(action) : reply), {
			headers: { 'content-type': 'application/json' }
		});
	}) as unknown as typeof fetch;
	const sheet = { SHEET_SECRET: 'test-secret', SHEET_URL: 'https://sheet.example/exec' };
	const deps: Deps = { db, sheet, fetcher, refresh: async () => undefined, hubAway: false };
	const edit: EditDeps = { db, env: sheet, fetcher, refresh: async () => undefined };
	return { deps, edit, sent };
}

/** The mirror after the Sheet changed: set slots and who is away on one row. */
async function mirror(id: string, slots: Record<string, string>, away?: string[]) {
	const snap = structuredClone(fixture) as Snapshot;
	const row = snap.services.find((s) => s.id === id)!;
	Object.assign(row.slots, slots);
	if (away) row.away = away;
	await upsertSnapshot(db, snap);
}

/** Pat sends "I can't make it" for 22 November, and the mirror catches up. */
async function patCant() {
	const { deps } = fakeSheet();
	const r = await cantMakeIt(deps, 'Pat', ROW, '', TODAY);
	expect(r.ok).toBe(true);
	await mirror(ROW, { tradSound: '' }, ['Riley', 'Pat']);
}

const returned = () =>
	(
		db.raw
			.prepare(`SELECT returned_at FROM declines WHERE person = 'Pat' AND service_id = ?`)
			.get(ROW) as { returned_at: string | null }
	).returned_at;

describe('"Handed back" on My Sundays', () => {
	it('shows the job as finding cover, then who covers it by first name', async () => {
		await patCant();
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([
			expect.objectContaining({ id: ROW, slot: 'tradSound', role: 'Sound', coveredBy: null })
		]);
		const mine = await loadMySundays(db, 'Pat', TODAY, new Date(T0));
		expect(mine.handedBack).toHaveLength(1);

		await mirror(ROW, { tradSound: 'Jordan Placeholder' }, ['Riley', 'Pat']);
		const [row] = await handedBackFor(db, 'Pat', TODAY);
		expect(row.coveredBy).toBe('Jordan');
	});

	it('leaves out a job that is no longer needed, one they hold again, and a past day', async () => {
		await patCant();
		await mirror(ROW, { tradSound: '—' }, ['Riley', 'Pat']);
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([]);
		await mirror(ROW, { tradSound: 'Pat' }, ['Riley']);
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([]);
		await mirror(ROW, { tradSound: '' }, ['Riley', 'Pat']);
		expect(await handedBackFor(db, 'Pat', '2026-11-23')).toEqual([]);
		// Nobody else's declines are ever read.
		expect(await handedBackFor(db, 'Sam', TODAY)).toEqual([]);
	});
});

describe('"I can make it after all"', () => {
	it('puts them back only through setSlot with expected "", un-marks away and emails nobody', async () => {
		await patCant();
		const { deps, sent } = fakeSheet();
		const r = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(r.ok).toBe(true);
		expect(r.message).toContain('Nobody is emailed');
		expect(sent).toEqual([
			expect.objectContaining({ action: 'setAway', by: 'Pat', person: 'Pat', away: false }),
			expect.objectContaining({
				action: 'setSlot',
				by: 'Nathan',
				id: ROW,
				slot: 'tradSound',
				value: 'Pat',
				expected: ''
			})
		]);
		// No mail action of any kind.
		expect(sent.some((a) => /notify|send|cantMakeIt/i.test(a.action))).toBe(false);
		expect(returned()).toBe(T0);

		// It is also "I'll be there" for that job, once the mirror shows them in it.
		await mirror(ROW, { tradSound: 'Pat' }, ['Riley']);
		const s = (await getService(db, ROW))!;
		const [c] = (await confirmationsFor(db, [ROW])).filter((x) => x.person === 'Pat');
		expect(isConfirmed(s, 'Pat', c)).toBe(true);
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([]);

		// A second press changes nothing and sends nothing.
		const again = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(again.ok).toBe(false);
		expect(sent).toHaveLength(2);
	});

	it('tells the leaders with a "Needs you" row', async () => {
		await patCant();
		const { deps } = fakeSheet();
		await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		const back = await backForQueue(db, TODAY, T0);
		expect(back).toEqual([expect.objectContaining({ person: 'Pat', date: ROW, job: 'Sound' })]);
		const queue = adminQueue(
			queueInputFrom(
				{ confirmCard: { date: null, cant: [] }, weeks: [], offers: [], signOffs: [], back },
				{ enquiries: 0, day: (iso) => iso, sync: 'ok' }
			)
		);
		expect(queue).toEqual([
			expect.objectContaining({ key: 'back', title: `Pat can make ${ROW} after all` })
		]);
		// Gone from the queue a week later, and once the Sunday has passed.
		const later = new Date(Date.parse(T0) + 8 * 864e5).toISOString();
		expect(await backForQueue(db, TODAY, later)).toEqual([]);
		expect(await backForQueue(db, '2026-11-23', T0)).toEqual([]);
	});

	it('is refused, and writes nothing, once someone else has the job', async () => {
		await patCant();
		await mirror(ROW, { tradSound: 'Jordan' }, ['Riley', 'Pat']);
		const { deps, sent } = fakeSheet();
		const r = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(r).toEqual({ ok: false, message: expect.stringContaining('Someone is covering') });
		expect(sent).toEqual([]);
		expect(returned()).toBeNull();
	});

	it('leaves the job with whoever the Sheet says took it first', async () => {
		await patCant();
		const { deps, sent } = fakeSheet((a: Action) =>
			a.action === 'setSlot'
				? { ok: false, reason: 'stale', current: 'Jordan' }
				: { ok: true, version: 'v2' }
		);
		const r = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(r).toEqual({ ok: false, message: expect.stringContaining('taken that job') });
		expect(sent.filter((a) => a.action === 'setSlot')).toHaveLength(1);
		// Still handed back, no stored yes, nothing for the leaders' queue.
		expect(returned()).toBeNull();
		expect((await confirmationsFor(db, [ROW])).filter((x) => x.person === 'Pat')).toEqual([]);
		expect(await backForQueue(db, TODAY, T0)).toEqual([]);
	});

	it('is only for a Sunday the person handed back themself', async () => {
		const { deps, sent } = fakeSheet();
		// Jordan holds a job that day and never handed it back.
		expect((await backAfterAll(deps, 'Jordan', ROW, TODAY, T0)).ok).toBe(false);
		await patCant();
		// Someone else cannot take Pat's job back for them.
		expect((await backAfterAll(deps, 'Sam', ROW, TODAY, T0)).ok).toBe(false);
		// A day that has gone.
		expect((await backAfterAll(deps, 'Pat', ROW, '2026-11-23', T0)).ok).toBe(false);
		expect(sent).toEqual([]);
	});
});

describe('a yes that no longer counts', () => {
	it('marks the card lapsed when the jobs it was for have changed', async () => {
		expect((await confirm(db, 'Pat', ROW, TODAY)).ok).toBe(true);
		let mine = await loadMySundays(db, 'Pat', TODAY, new Date(T0));
		expect(mine.next).toMatchObject({ id: ROW, confirmed: true });
		expect(mine.next?.lapsed).toBeUndefined();

		// A leader moves Pat to another job on the same row.
		await mirror(ROW, { tradSound: 'Jordan', tradPro: 'Pat', contSound: 'Robin' });
		mine = await loadMySundays(db, 'Pat', TODAY, new Date(T0));
		expect(mine.next).toMatchObject({ id: ROW, confirmed: false, lapsed: true });

		// Never answered is plain "not yet", not lapsed.
		const lee = await loadMySundays(db, 'Lee', TODAY, new Date(T0));
		expect(lee.next?.confirmed).toBe(false);
		expect(lee.next?.lapsed).toBeUndefined();
	});
});

describe('the facts on an ask and an open job', () => {
	const OPEN = { serviceId: '2026-11-29', slot: 'tradCamera' } as const;

	it('a cover ask carries the time, arrive by, room, first names and a fixed day', async () => {
		const candidates = await askableFor(db, TODAY, OPEN.serviceId, OPEN.slot);
		const asked = candidates[0];
		const a = await askToCover(db, 'Jordan', { ...OPEN, asked, candidates }, TODAY, T0);
		expect(a.ok).toBe(true);
		const [r] = await myRequests(db, asked, TODAY, T0);
		expect(r).toMatchObject({ job: 'Camera', tone: 'cam', service: 'Traditional' });
		expect(r.time).toBeTruthy();
		expect(r.arrive).toBeTruthy();
		expect(r.room).toBeTruthy();
		// The other Traditional jobs that day, first names, never the reader or an open job.
		expect(r.with).toEqual(['Lee', 'Jordan', 'Alex']);
		// 48 hours on from 21 November, on the church's calendar: a day, never "time left".
		expect(r.answerBy).toBe('2026-11-23');
		expect(JSON.stringify(r)).not.toMatch(/@|phone/i);
	});

	it('an open job carries its time and arrive by', async () => {
		const [job] = await openJobsFor(db, 'Pat', TODAY);
		expect(job).toMatchObject({ slot: 'tradCamera', job: 'Camera' });
		expect(job.time).toBeTruthy();
		expect(job.arrive).toBeTruthy();
	});

	it('an accepted offer is also "I\'ll be there" for that job', async () => {
		const o = await offerSlot(db, 'Pat', OPEN, TODAY, T0);
		if (!o.ok) throw new Error(o.message);
		const { edit } = fakeSheet();
		expect((await acceptOffer(edit, 'Jordan', o.id, TODAY, T0)).ok).toBe(true);
		await mirror(OPEN.serviceId, { tradCamera: 'Pat' });
		const s = (await getService(db, OPEN.serviceId))!;
		const [c] = (await confirmationsFor(db, [OPEN.serviceId])).filter((x) => x.person === 'Pat');
		expect(isConfirmed(s, 'Pat', c)).toBe(true);
	});
});
