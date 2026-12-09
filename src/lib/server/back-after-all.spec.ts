// UI unity wave 2.1, the server side: "I can make it after all", "Handed back", a lapsed yes,
// the facts on a cover ask and an open job, and the stored yes when a leader accepts an offer.
// Over the real migrations (node:sqlite) and the fixture rota (placeholder names) seeded into the
// hub, which answers every write; nobody is emailed by anything here.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import type { EditDeps } from './admin-actions';
import { askableFor } from './admin-data';
import { backAfterAll, backForQueue } from './back-after-all';
import { confirm, confirmationsFor, isConfirmed } from './confirmations';
import { getService } from './db';
import { callAction } from './sheet';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';
import { hubAvAction } from './av-rota';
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
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

const refresh = () => refreshMirror({ DB: db }, { force: true, who: 'test' });

/** The hub answers; the mirror catches up through the same refresh the pull runs. */
function hubDeps() {
	const sheet = { DB: db };
	const deps: Deps = { db, sheet, refresh, hubAway: false };
	const edit: EditDeps = { db, env: sheet, refresh };
	return { deps, edit };
}

/** What the hub's Schedule row holds now. */
const hubRow = (id: string) =>
	db.raw
		.prepare(
			`SELECT trad_sound, trad_pro, trad_camera, cont_sound, away FROM av_sundays WHERE service_id = ?`
		)
		.get(id) as Record<string, string>;
const hubHistory = () =>
	db.raw
		.prepare(`SELECT who, field, new_value FROM av_history WHERE source = 'hub' ORDER BY id`)
		.all()
		.map((r) => ({ ...r })) as { who: string; field: string; new_value: string }[];

/** A leader changes one job in the hub, and the mirror catches up. */
async function hubSet(id: string, slot: string, value: string) {
	const r = await callAction(
		{ DB: db },
		{ action: 'setSlot', by: 'Nathan', id, slot: slot as 'tradSound', value }
	);
	expect(r.ok).toBe(true);
	await refresh();
}

/** Pat sends "I can't make it" for 22 November; the hub frees the job and marks them away. */
async function patCant() {
	const { deps } = hubDeps();
	const r = await cantMakeIt(deps, 'Pat', ROW, '', TODAY);
	expect(r.ok).toBe(true);
	expect(hubRow(ROW)).toMatchObject({ trad_sound: '' });
	expect(hubRow(ROW).away.split(', ')).toContain('Pat');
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

		await hubSet(ROW, 'tradSound', 'Alex');
		const [row] = await handedBackFor(db, 'Pat', TODAY);
		expect(row.coveredBy).toBe('Alex');
	});

	it('leaves out a job that is no longer needed, one they hold again, and a past day', async () => {
		await patCant();
		await hubSet(ROW, 'tradSound', '—');
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([]);
		await hubSet(ROW, 'tradSound', 'Pat');
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([]);
		await hubSet(ROW, 'tradSound', '');
		expect(await handedBackFor(db, 'Pat', '2026-11-23')).toEqual([]);
		// Nobody else's declines are ever read.
		expect(await handedBackFor(db, 'Sam', TODAY)).toEqual([]);
	});
});

describe('"I can make it after all"', () => {
	it('puts them back only through setSlot with expected "", un-marks away and emails nobody', async () => {
		await patCant();
		const before = hubHistory().length;
		const { deps } = hubDeps();
		const r = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(r.ok).toBe(true);
		expect(r.message).toContain('Nobody is emailed');
		// One write un-marks away (as Pat), one fills the job (as a leader named in Setup, never Pat).
		expect(hubRow(ROW).trad_sound).toBe('Pat');
		expect(hubRow(ROW).away.split(', ')).not.toContain('Pat');
		const written = hubHistory().slice(before);
		expect(written.map((h) => [h.field, h.new_value])).toEqual([
			['away', expect.not.stringContaining('Pat')],
			['trad_sound', 'Pat']
		]);
		expect(written[0].who).toBe('Pat');
		expect(['Nathan', 'Josh', 'Leslie']).toContain(written[1].who);
		expect(returned()).toBe(T0);

		// It is also "I'll be there" for that job, once the mirror shows them in it.
		const s = (await getService(db, ROW))!;
		const [c] = (await confirmationsFor(db, [ROW])).filter((x) => x.person === 'Pat');
		expect(isConfirmed(s, 'Pat', c)).toBe(true);
		expect(await handedBackFor(db, 'Pat', TODAY)).toEqual([]);

		// A second press changes nothing and sends nothing.
		const again = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(again.ok).toBe(false);
		expect(hubHistory().slice(before)).toHaveLength(2);
	});

	it('tells the leaders with a "Needs you" row', async () => {
		await patCant();
		const { deps } = hubDeps();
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
		await hubSet(ROW, 'tradSound', 'Alex');
		const before = hubHistory().length;
		const { deps } = hubDeps();
		const r = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(r).toEqual({ ok: false, message: expect.stringContaining('Someone is covering') });
		expect(hubHistory()).toHaveLength(before);
		expect(hubRow(ROW).trad_sound).toBe('Alex');
		expect(returned()).toBeNull();
	});

	it('leaves the job with whoever the hub says took it first', async () => {
		await patCant();
		// Someone fills it in the hub a moment before the page's copy catches up (no refresh).
		expect(
			await hubAvAction(db, {
				action: 'setSlot',
				by: 'Nathan',
				id: ROW,
				slot: 'tradSound',
				value: 'Alex',
				expected: ''
			})
		).toMatchObject({ ok: true });
		const { deps } = hubDeps();
		const r = await backAfterAll(deps, 'Pat', ROW, TODAY, T0);
		expect(r).toEqual({ ok: false, message: expect.stringContaining('taken that job') });
		expect(hubRow(ROW).trad_sound).toBe('Alex');
		// Still handed back, no stored yes, nothing for the leaders' queue.
		expect(returned()).toBeNull();
		expect((await confirmationsFor(db, [ROW])).filter((x) => x.person === 'Pat')).toEqual([]);
		expect(await backForQueue(db, TODAY, T0)).toEqual([]);
	});

	it('is only for a Sunday the person handed back themself', async () => {
		const { deps } = hubDeps();
		// Jordan holds a job that day and never handed it back.
		expect((await backAfterAll(deps, 'Jordan', ROW, TODAY, T0)).ok).toBe(false);
		await patCant();
		const before = hubHistory().length;
		// Someone else cannot take Pat's job back for them.
		expect((await backAfterAll(deps, 'Sam', ROW, TODAY, T0)).ok).toBe(false);
		// A day that has gone.
		expect((await backAfterAll(deps, 'Pat', ROW, '2026-11-23', T0)).ok).toBe(false);
		expect(hubHistory().slice(before)).toEqual([]);
	});
});

describe('a yes that no longer counts', () => {
	it('marks the card lapsed when the jobs it was for have changed', async () => {
		expect((await confirm(db, 'Pat', ROW, TODAY)).ok).toBe(true);
		let mine = await loadMySundays(db, 'Pat', TODAY, new Date(T0));
		expect(mine.next).toMatchObject({ id: ROW, confirmed: true });
		expect(mine.next?.lapsed).toBeUndefined();

		// A leader moves Pat to another job on the same row.
		await hubSet(ROW, 'tradSound', 'Alex');
		await hubSet(ROW, 'tradCamera', 'Pat');
		await hubSet(ROW, 'contSound', 'Casey');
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
		const { edit } = hubDeps();
		expect((await acceptOffer(edit, 'Jordan', o.id, TODAY, T0)).ok).toBe(true);
		expect(hubRow(OPEN.serviceId).trad_camera).toBe('Pat');
		const s = (await getService(db, OPEN.serviceId))!;
		const [c] = (await confirmationsFor(db, [OPEN.serviceId])).filter((x) => x.person === 'Pat');
		expect(isConfirmed(s, 'Pat', c)).toBe(true);
	});
});
