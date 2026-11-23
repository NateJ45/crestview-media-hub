// The daily counts behind /admin/report: what computeStats counts, the one-row-a-day upsert,
// the 60-minute write gap, that a sync keeps the table, and that no name gets stored.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { setTick, upsertSnapshot } from './db';
import { jobStats, onRota, trainedPeople, trainStats } from './admin-data';
import { listPeople, listTraining, servicesInRange } from './db';
import {
	MIN_WRITE_GAP_MS,
	STATS_VERSION,
	computeStats,
	listDailyStats,
	maybeRecordDailyStats,
	recordDailyStats
} from './stats';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

function addSession(email: string, updatedAt: string) {
	const id = `u-${email}`;
	db.raw
		.prepare(
			`INSERT OR IGNORE INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, ?, ?)`
		)
		.run(id, email, email, '2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z');
	db.raw
		.prepare(
			`INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, userId) VALUES (?, ?, ?, ?, ?, ?)`
		)
		.run(`s-${Math.random()}`, '2027-05-01', `t-${Math.random()}`, '2026-11-01', updatedAt, id);
}

describe('computeStats', () => {
	it('matches the figures the coordinator pages already show', async () => {
		const s = await computeStats(db, TODAY);
		const services = await servicesInRange(db, TODAY, '2027-01-15');
		const jobs = jobStats(services);
		const needed = jobs.reduce((n, j) => n + j.needed, 0);
		const filled = jobs.reduce((n, j) => n + j.filled, 0);
		expect(s.v).toBe(STATS_VERSION);
		expect(s.day).toBe(TODAY);
		expect(s.weeks8).toEqual({
			needed,
			filled,
			open: needed - filled,
			rate: Math.round((filled / needed) * 100)
		});
		expect(s.nextDay.date).toBe('2026-11-22');
		const training = await listTraining(db);
		const train = trainStats(training);
		expect(s.people.onRota).toBe(onRota(await listPeople(db)).length);
		expect(s.people.trainedAny).toBe(trainedPeople(training));
		expect(s.people.trained.sound).toBe(train.find((t) => t.tone === 'sound')!.trained);
		expect(s.people.learning.cam).toBe(train.find((t) => t.tone === 'cam')!.learning);
	});

	it('counts sign-ins ever and in the last 30 days, per account once', async () => {
		addSession('pat@example.com', '2026-11-20T15:00:00.000Z');
		addSession('pat@example.com', '2026-11-21T09:00:00.000Z');
		addSession('jordan@example.com', '2026-09-01T12:00:00.000Z');
		addSession('stranger@example.com', '2026-11-21T10:00:00.000Z'); // not on the Roster
		const s = await computeStats(db, TODAY);
		expect(s.signIns).toEqual({ ever: 2, last30: 1 });
	});

	it('counts confirmations for the next service day and the ones made that day, by via', async () => {
		const put = db.raw.prepare(
			`INSERT INTO confirmations (person, service_id, slots, at, via) VALUES (?, ?, ?, ?, ?)`
		);
		put.run('Pat', '2026-11-22', 'tradSound', '2026-11-21T15:00:00.000Z', 'app');
		put.run('Morgan', '2026-11-22', 'tradStream', '2026-11-21T16:00:00.000Z', 'link');
		put.run('Lee', '2026-11-22', 'contPro', '2026-11-19T16:00:00.000Z', 'app');
		const s = await computeStats(db, TODAY);
		expect(s.confirmations.date).toBe('2026-11-22');
		expect(s.confirmations.confirmed).toBe(3);
		expect(s.confirmations.madeToday).toEqual({ app: 1, link: 1 });
		// Six slots, five people hold them, plus the Photo and Video people: the others have not said yet.
		expect(s.confirmations.confirmed + s.confirmations.notYet + s.confirmations.cant).toBe(7);
	});

	it('counts enquiries and recent swaps without reading who they are', async () => {
		const put = db.raw.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, status, ip_hash) VALUES (?, ?, ?, ?, ?, ?)`
		);
		put.run('2026-11-20T10:00:00.000Z', 'Sam', 'sam@example.com', 'any', 'new', 'h1');
		put.run('2026-10-01T10:00:00.000Z', 'Pat', 'pat@example.com', 'cam', 'contacted', 'h2');
		const s = await computeStats(db, TODAY);
		expect(s.enquiries).toEqual({ waiting: 1, last30: 1, total: 2 });
		// The fixture has one Swap Log row (Nov 18). Add one inside and one outside 30 days.
		const log = db.raw.prepare(`INSERT INTO logs (kind, pos, data) VALUES ('swaps', ?, ?)`);
		log.run(10, JSON.stringify({ submitted: '2026-11-01T12:00:00.000Z' }));
		log.run(11, JSON.stringify({ submitted: '2026-09-01T12:00:00.000Z' }));
		expect((await computeStats(db, TODAY)).swaps.last30).toBe(2);
	});

	it('reads checklist use for the latest past service day', async () => {
		await setTick(db, 'Pat', '2026-11-22', 'Traditional|Sound|0', true);
		await setTick(db, 'Lee', '2026-11-22', 'Contemporary|ProPresenter|1', true);
		await setTick(db, 'Lee', '2026-11-22', 'Contemporary|ProPresenter|2', true);
		await setTick(db, 'Outsider', '2026-11-22', 'x|y|0', true); // held no job that day
		const s = await computeStats(db, '2026-11-23');
		expect(s.checklist).toEqual({ date: '2026-11-22', withJob: 5, ticked: 2 });
		// No past service day yet as of the fixture's first Sunday.
		expect((await computeStats(db, '2026-11-22')).checklist).toEqual({
			date: null,
			withJob: 0,
			ticked: 0
		});
	});

	it('stores counts only: no rota name appears anywhere in the JSON', async () => {
		addSession('pat@example.com', '2026-11-21T09:00:00.000Z');
		await setTick(db, 'Pat', '2026-11-22', 'a|b|0', true);
		const json = JSON.stringify(await computeStats(db, '2026-11-23'));
		const names = (await listPeople(db)).flatMap((p) => [p.rota, p.full, p.email]).filter(Boolean);
		for (const n of names) expect(json).not.toContain(n);
	});
});

describe('recordDailyStats', () => {
	it('keeps one row a day and the last run wins', async () => {
		await recordDailyStats(db, TODAY, new Date('2026-11-21T14:00:00Z'));
		db.raw.prepare(`UPDATE enquiries SET status = status`).run();
		db.raw
			.prepare(
				`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES (?, 'x', 'y', 'any', 'h')`
			)
			.run('2026-11-21T14:30:00.000Z');
		await recordDailyStats(db, TODAY, new Date('2026-11-21T15:00:00Z'));
		const rows = db.raw.prepare(`SELECT day, at FROM daily_stats`).all() as {
			day: string;
			at: string;
		}[];
		expect(rows).toHaveLength(1);
		expect(rows[0].at).toBe('2026-11-21T15:00:00.000Z');
		expect((await listDailyStats(db, '2026-11-01'))[0].enquiries.total).toBe(1);
	});

	it('survives a sync: upsertSnapshot leaves daily_stats alone', async () => {
		await recordDailyStats(db, TODAY);
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM daily_stats`).get()).toEqual({ n: 1 });
	});

	it('ignores rows of a version it does not know', async () => {
		db.raw
			.prepare(`INSERT INTO daily_stats (day, data, at) VALUES ('2026-11-01', ?, 'x')`)
			.run(JSON.stringify({ v: 99, day: '2026-11-01' }));
		db.raw
			.prepare(`INSERT INTO daily_stats (day, data, at) VALUES ('2026-11-02', 'not json', 'x')`)
			.run();
		expect(await listDailyStats(db, '2026-01-01')).toEqual([]);
	});
});

describe('maybeRecordDailyStats (the 60-minute skip)', () => {
	const at = (iso: string) => new Date(iso);

	it('writes the first time, skips inside the hour, writes again after it', async () => {
		const t0 = at('2026-11-21T14:00:00Z');
		expect(await maybeRecordDailyStats(db, t0)).toBe('written');
		expect(await maybeRecordDailyStats(db, new Date(+t0 + 5 * 60_000))).toBe('fresh');
		expect(await maybeRecordDailyStats(db, new Date(+t0 + MIN_WRITE_GAP_MS - 1))).toBe('fresh');
		expect(await maybeRecordDailyStats(db, new Date(+t0 + MIN_WRITE_GAP_MS))).toBe('written');
		const row = db.raw.prepare(`SELECT at FROM daily_stats`).get() as { at: string };
		expect(row.at).toBe(new Date(+t0 + MIN_WRITE_GAP_MS).toISOString());
	});

	it('a new day always writes', async () => {
		await maybeRecordDailyStats(db, at('2026-11-21T14:00:00Z'));
		expect(await maybeRecordDailyStats(db, at('2026-11-22T14:05:00Z'))).toBe('written');
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM daily_stats`).get()).toEqual({ n: 2 });
	});

	it('never throws: a broken database answers "failed"', async () => {
		const broken = {
			prepare: () => ({ bind: () => ({ first: () => Promise.reject(new Error('x')) }) })
		};
		expect(await maybeRecordDailyStats(broken as unknown as D1Database)).toBe('failed');
	});
});
