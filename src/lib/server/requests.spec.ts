// "Can't make it" to a covered slot, over the real migrations (node:sqlite) and the fixture
// rota (placeholder names) seeded into the hub, which answers every write; nobody is emailed or
// texted by anything here.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { askableFor, overviewData } from './admin-data';
import { getService, listPeople, listTraining, servicesInRange } from './db';
import { hubAvAction } from './av-rota';
import { refreshMirror } from './sync';
import { seedRota } from './rota-seed.testutil';
import { confirmationsFor, isConfirmed } from './confirmations';
import {
	answerRequest,
	askToCover,
	cleanSuggestions,
	coverFor,
	coverForPerson,
	declinesFor,
	expireRequests,
	myRequests,
	requestStats,
	withdrawRequest
} from './requests';
import { cantMakeIt, type Deps } from './team-actions';

const TODAY = '2026-11-21';
const T0 = '2026-11-21T15:00:00.000Z';
const hours = (h: number) => new Date(Date.parse(T0) + h * 3_600_000).toISOString();
const OPEN = { id: '2026-11-29', slot: 'tradCamera' } as const;
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
});

/** The hub answers; `refreshes` counts the pulls asked for after a successful write. */
function hubDeps() {
	let refreshed = 0;
	const deps: Deps = {
		db,
		sheet: { DB: db },
		refresh: async () => {
			refreshed++;
			await refreshMirror({ DB: db }, { force: true, who: 'test' });
		}
	};
	return { deps, refreshes: () => refreshed };
}

/** What the hub's Schedule row holds for the open Camera job, and who wrote it. */
const camera = () =>
	(
		db.raw.prepare(`SELECT trad_camera AS v FROM av_sundays WHERE service_id = ?`).get(OPEN.id) as {
			v: string;
		}
	).v;
const cameraWrites = () =>
	db.raw
		.prepare(
			`SELECT who, new_value FROM av_history WHERE source = 'hub' AND field = 'trad_camera' ORDER BY id`
		)
		.all()
		.map((r) => ({ ...r })) as { who: string; new_value: string }[];
/** Someone fills the Camera job in the hub before the page's copy catches up (no refresh). */
async function takenInHub(not: string) {
	const taker = ['Casey', 'Lee'].find((n) => n !== not)!;
	expect(
		await hubAvAction(db, {
			action: 'setSlot',
			by: 'Josh',
			id: OPEN.id,
			slot: OPEN.slot,
			value: taker,
			expected: ''
		})
	).toMatchObject({ ok: true });
	return taker;
}

async function askable() {
	const names = await askableFor(db, TODAY, OPEN.id, OPEN.slot);
	expect(names.length).toBeGreaterThan(1);
	return names;
}

async function ask(by: string, asked: string, now = T0) {
	return askToCover(
		db,
		by,
		{ serviceId: OPEN.id, slot: OPEN.slot, asked, candidates: await askable() },
		TODAY,
		now
	);
}

const status = (id: string) =>
	(db.raw.prepare(`SELECT status, outcome FROM slot_requests WHERE id = ?`).get(id) as {
		status: string;
		outcome: string;
	}) ?? null;

describe('who could cover', () => {
	it('lists people for the job being given up, never the person leaving or anyone busy', async () => {
		const [services, people, training] = await Promise.all([
			servicesInRange(db, TODAY, '2027-01-15'),
			listPeople(db),
			listTraining(db)
		]);
		const cover = coverFor(services, people, training, '2026-11-22', 'Pat');
		const names = (cover.tradSound ?? []).map((c) => c.name);
		expect(Object.keys(cover)).toEqual(['tradSound']);
		const row = services.find((s) => s.id === '2026-11-22')!;
		for (const n of names) {
			expect(n).not.toBe('Pat');
			expect(Object.values(row.slots)).not.toContain(n);
			expect(row.away).not.toContain(n);
		}
	});

	it('gives the volunteer names only, for each row they have a job on', async () => {
		const map = await coverForPerson(db, 'Pat', TODAY);
		expect(Object.keys(map)).toContain('2026-11-22');
		for (const slots of Object.values(map))
			for (const list of Object.values(slots))
				for (const c of list!) expect(Object.keys(c).sort()).toEqual(['beside', 'name']);
	});

	it('keeps only a suggestion that is on the cover list', () => {
		const f = new FormData();
		f.set('suggest_tradSound', 'Jordan');
		f.set('suggest_contPro', 'Somebody Typed');
		const cover = { tradSound: [{ name: 'Jordan' }], contPro: [{ name: 'Lee' }] };
		expect(cleanSuggestions(f, cover)).toEqual({ tradSound: 'Jordan' });
	});
});

describe("can't make it records the decline", () => {
	it('records the freed job and who said yes, only after the hub took it', async () => {
		const f = hubDeps();
		await cantMakeIt(f.deps, 'Pat', '2026-11-22', '', TODAY, { tradSound: 'Jordan' });
		const d = await declinesFor(db, ['2026-11-22']);
		expect(d.get('2026-11-22:tradSound')).toMatchObject({ person: 'Pat', suggested: 'Jordan' });
	});

	it('records nothing when the hub refuses', async () => {
		const f = hubDeps();
		// Pat was moved off the job in the hub before the page's copy caught up.
		await hubAvAction(db, {
			action: 'setSlot',
			by: 'Josh',
			id: '2026-11-22',
			slot: 'tradSound',
			value: 'Alex',
			expected: 'Pat'
		});
		await cantMakeIt(f.deps, 'Pat', '2026-11-22', '', TODAY, { tradSound: 'Jordan' });
		expect((await declinesFor(db, ['2026-11-22'])).size).toBe(0);
	});
});

describe('asking someone to cover', () => {
	it('opens one ask and shows it on their My Sundays', async () => {
		const [first] = await askable();
		const r = await ask('Nathan', first);
		expect(r.ok).toBe(true);
		const mine = await myRequests(db, first, TODAY, hours(1));
		expect(mine).toHaveLength(1);
		expect(mine[0]).toMatchObject({ date: '2026-11-29', job: 'Camera', askedBy: 'Nathan' });
	});

	it('lets only one of two leaders asking at once in', async () => {
		const [a, b] = await askable();
		const candidates = await askable();
		const both = await Promise.all([
			askToCover(
				db,
				'Josh',
				{ serviceId: OPEN.id, slot: OPEN.slot, asked: a, candidates },
				TODAY,
				T0
			),
			askToCover(
				db,
				'Jess',
				{ serviceId: OPEN.id, slot: OPEN.slot, asked: b, candidates },
				TODAY,
				T0
			)
		]);
		expect(both.filter((r) => r.ok)).toHaveLength(1);
		const refused = both.find((r) => !r.ok)!;
		expect(refused.message).toMatch(/already asked/);
		const open = db.raw
			.prepare(`SELECT COUNT(*) AS n FROM slot_requests WHERE status = 'open'`)
			.get() as { n: number };
		expect(open.n).toBe(1);
	});

	it('the database itself refuses a second open ask for the same slot', async () => {
		const [a] = await askable();
		await ask('Josh', a);
		expect(() =>
			db.raw
				.prepare(
					`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at)
					 VALUES ('x', ?, ?, 'Sam', 'Jess', ?, ?)`
				)
				.run(OPEN.id, OPEN.slot, T0, hours(48))
		).toThrow();
	});

	it('refuses a filled slot, a past Sunday, and someone not free and trained', async () => {
		const candidates = await askable();
		const filled = await askToCover(
			db,
			'Nathan',
			{ serviceId: '2026-11-22', slot: 'tradSound', asked: candidates[0], candidates },
			TODAY,
			T0
		);
		expect(filled).toMatchObject({ ok: false, message: 'That job is already filled: Pat.' });
		const past = await askToCover(
			db,
			'Nathan',
			{ serviceId: OPEN.id, slot: OPEN.slot, asked: candidates[0], candidates },
			'2026-12-01',
			T0
		);
		expect(past.ok).toBe(false);
		expect((await ask('Nathan', 'Nobody')).ok).toBe(false);
	});

	it('can be taken back, then someone else asked', async () => {
		const [a, b] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		expect((await withdrawRequest(db, 'Nathan', r.request.id)).ok).toBe(true);
		expect((await withdrawRequest(db, 'Nathan', r.request.id)).ok).toBe(false);
		expect((await ask('Nathan', b)).ok).toBe(true);
	});
});

describe('answering', () => {
	it('a yes fills the slot through setSlot as the leader who asked, with expected blank', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		const f = hubDeps();
		const out = await answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(2));
		expect(out).toMatchObject({ ok: true, filled: true });
		expect(camera()).toBe(a);
		expect(cameraWrites()).toEqual([{ who: 'Nathan', new_value: a }]);
		expect(f.refreshes()).toBe(1);
		expect(status(r.request.id).status).toBe('yes');
	});

	it('a yes also says "I\'ll be there" for that slot, and counts once the copy shows them in it', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		const f = hubDeps();
		await answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(2));
		const [row] = await confirmationsFor(db, [OPEN.id]);
		expect(row).toMatchObject({ person: a, serviceId: OPEN.id, slots: OPEN.slot, via: 'app' });
		const s = await getService(db, OPEN.id);
		expect(isConfirmed(s!, a, row)).toBe(true);
	});

	it('a no, or a yes the hub refuses, records no "I\'ll be there"', async () => {
		const [a, b] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		await takenInHub(a);
		await answerRequest(hubDeps().deps, a, r.request.id, 'yes', TODAY, hours(1));
		expect(status(r.request.id).status).toBe('taken');
		const r2 = await ask('Nathan', b, hours(2));
		if (!r2.ok) throw new Error(r2.message);
		await answerRequest(hubDeps().deps, b, r2.request.id, 'no', TODAY, hours(3));
		expect(await confirmationsFor(db, [OPEN.id])).toEqual([]);
	});

	it('only the person asked can answer', async () => {
		const [a, b] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		const f = hubDeps();
		expect((await answerRequest(f.deps, b, r.request.id, 'yes', TODAY, hours(1))).ok).toBe(false);
		expect(cameraWrites()).toEqual([]);
	});

	it('a double tap writes once', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		const f = hubDeps();
		const both = await Promise.all([
			answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(1)),
			answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(1))
		]);
		expect(cameraWrites()).toHaveLength(1);
		expect(both.filter((x) => x.filled)).toHaveLength(1);
	});

	it('a yes after someone else filled the slot (seen in the copy) writes nothing', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		db.raw.prepare(`UPDATE services SET trad_camera = 'Morgan' WHERE id = ?`).run(OPEN.id);
		const f = hubDeps();
		const out = await answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(3));
		expect(out).toMatchObject({ ok: false, message: expect.stringMatching(/already taken/) });
		expect(cameraWrites()).toEqual([]);
		expect(camera()).toBe('');
		expect(status(r.request.id)).toEqual({ status: 'taken', outcome: 'Filled by Morgan' });
	});

	it('a yes the hub refuses as stale (filled meanwhile) closes as taken, nothing overwritten', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		const taker = await takenInHub(a);
		const f = hubDeps();
		const out = await answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(3));
		expect(out.ok).toBe(false);
		expect(f.refreshes()).toBe(0);
		expect(camera()).toBe(taker);
		expect(status(r.request.id)).toEqual({ status: 'taken', outcome: `Filled by ${taker}` });
	});

	it('a yes the hub will not take (no longer on the Camera list) closes as failed for a leader to do', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		db.raw.exec("UPDATE av_training SET value = 'Not trained' WHERE job = 'camera'");
		const f = hubDeps();
		const out = await answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(1));
		expect(out).toMatchObject({ ok: false, message: expect.stringMatching(/will do it/) });
		expect(status(r.request.id).status).toBe('failed');
		expect(camera()).toBe('');
		expect(await confirmationsFor(db, [OPEN.id])).toEqual([]);
	});

	it('a no hands it back: the leader sees who said no and can ask again', async () => {
		const [a, b] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		const f = hubDeps();
		expect((await answerRequest(f.deps, a, r.request.id, 'no', TODAY, hours(1))).ok).toBe(true);
		expect(cameraWrites()).toEqual([]);
		const gap = (await overviewData(db, TODAY, hours(1))).weeks
			.flatMap((w) => w.slots)
			.find((s) => s.id === OPEN.id && s.slot === OPEN.slot)!;
		expect(gap.declined).toEqual([a]);
		expect(gap.request?.status).toBe('no');
		expect((await ask('Jess', b, hours(2))).ok).toBe(true);
	});

	it('no answer in 48 hours: it closes, leaves their list, and the slot can be asked again', async () => {
		const [a, b] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		expect(await myRequests(db, a, TODAY, hours(47))).toHaveLength(1);
		expect(await myRequests(db, a, TODAY, hours(49))).toHaveLength(0);
		expect(status(r.request.id)).toEqual({ status: 'expired', outcome: 'No answer in 48 hours' });
		const f = hubDeps();
		const late = await answerRequest(f.deps, a, r.request.id, 'yes', TODAY, hours(50));
		expect(late.ok).toBe(false);
		expect(cameraWrites()).toEqual([]);
		expect((await ask('Nathan', b, hours(50))).ok).toBe(true);
	});

	it('a yes stuck mid-write goes back to open after two minutes', async () => {
		const [a] = await askable();
		const r = await ask('Nathan', a);
		if (!r.ok) throw new Error(r.message);
		db.raw
			.prepare(`UPDATE slot_requests SET status = 'answering', answered_at = ? WHERE id = ?`)
			.run(hours(1), r.request.id);
		await expireRequests(db, new Date(Date.parse(hours(1)) + 3 * 60_000).toISOString());
		expect(status(r.request.id).status).toBe('open');
	});
});

describe('report counts', () => {
	it('counts declines, asks, fills and the typical time to fill', async () => {
		const f = hubDeps();
		// A decline at T0 on the open slot, then an ask one hour later, yes at three hours.
		db.raw
			.prepare(
				`INSERT INTO declines (id, service_id, slot, person, suggested, at) VALUES ('d1', ?, ?, 'Pat', '', ?)`
			)
			.run(OPEN.id, OPEN.slot, T0);
		const [a, b] = await askable();
		const first = await ask('Nathan', a, hours(0.5));
		if (!first.ok) throw new Error(first.message);
		await answerRequest(f.deps, a, first.request.id, 'no', TODAY, hours(0.75));
		const second = await ask('Nathan', b, hours(1));
		if (!second.ok) throw new Error(second.message);
		await answerRequest(f.deps, b, second.request.id, 'yes', TODAY, hours(3));
		expect(await requestStats(db, hours(-1), hours(10))).toEqual({
			declines: 1,
			sent: 2,
			filled: 1,
			saidNo: 1,
			noAnswer: 0,
			medianHours: 3
		});
	});
});
