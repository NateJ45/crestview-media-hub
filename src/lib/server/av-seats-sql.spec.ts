// Slice 6 (docs/TEAMS-AS-DATA-AUDIT.md). The rota's one table holds every team's seats. Its general
// readers (`rotaSeats`) give a hub-added team's seats beside the rest and change nothing else in
// their answer. "How many of each job" (`avSeats`) opens and closes AV and Creative places, so it
// must neither see nor touch another team's: the same statement without the team test gives the
// same answer on a rota with no such team, and with one the answer still does not move. Photo
// and Video, in the table since migration 0241, have their own spec (creative-seats.spec.ts).
// Placeholder names only.
import { afterEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { setCatalog } from '#lib/catalog.js';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { avSeats, rotaSeats } from './av-seats-sql';
import { avStamp, hubAvAction, readAv, readAvHousekeeping, seedAv } from './av-rota';
import { dayRows } from './av-cells.testutil';
import { hubCatalogAction, loadCatalog, readComingRows, upcomingByJob } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { repeatViews } from './repeats';
import { seedRota } from './rota-seed.testutil';

const NOW = new Date('2026-01-05T15:00:00Z');
const AT = '2025-01-01T00:00:00.000Z';
const FROM = '2026-01-05';
const snap = () => structuredClone(fixture) as Snapshot;
type Db = ReturnType<typeof memoryD1>;

/** The database as the readers saw it before: the team test is taken out of every statement. */
function unfiltered(db: Db) {
	let cut = 0;
	const prepare = (sql: string) => {
		let old = sql;
		for (const c of ['slot', 'a.slot'] as const)
			old = old.replaceAll(avSeats(c), `${c} NOT IN ('photo', 'video')`);
		if (old !== sql) cut += 1;
		return db.prepare(old);
	};
	const proxy = new Proxy(db, {
		get: (t, k) => {
			if (k === 'prepare') return prepare;
			const v = Reflect.get(t, k) as unknown;
			return typeof v === 'function' ? v.bind(t) : v;
		}
	});
	return { db: proxy, cuts: () => cut };
}

/** The rota as it can be today: seeded, an added service, a repeat, and the odd rows past the six. */
async function hub() {
	const db = memoryD1();
	await seedRota(db, snap());
	await loadCatalog(db);
	const add: Action = {
		action: 'addService',
		by: 'Sam',
		name: 'Evening',
		time: '17:00',
		placeId: 'main',
		streamed: false,
		from: FROM,
		counts: { sound: 1, camera: 2 }
	};
	expect(await hubCatalogAction(db, add, NOW)).toMatchObject({ ok: true });
	const repeat: Action = {
		action: 'addRepeat',
		by: 'Sam',
		name: 'Prayer evening',
		type: 'cont',
		times: '7:00 pm',
		counts: { sound: 1, pro: 0 },
		rule: 'monthly:1',
		from: '2026-02-04'
	};
	expect(await hubAvAction(db, repeat, NOW)).toMatchObject({ ok: true });
	const evening = (await loadCatalog(db)).types.find((t) => t.name === 'Evening')!.key;
	const days = db.raw
		.prepare(
			`SELECT service_id AS id FROM av_sundays WHERE special = 0 AND date >= ? ORDER BY date`
		)
		.all(FROM) as { id: string }[];
	// Seats the table really holds that are not the six: a second Camera, a second Photo, and a job
	// nobody remembers.
	for (const slot of ['trad:camera:2', 'day:photo:2', 'trad:oldjob:1'])
		put(db, days[0].id, slot, 'Pat');
	return { db, evening, days };
}
const put = (db: Db, id: string, slot: string, person: string, at = AT) =>
	db.raw
		.prepare(
			`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, 'test')`
		)
		.run(id, slot, person, at);

/** Another team's seats on every date: a job of team xyz, on two services and for the whole date. */
function otherTeams(db: Db, evening: string) {
	db.raw
		.prepare(
			`INSERT INTO jobs (key, team, name, sort, hue, icon, arrive_minutes)
			 VALUES ('door', 'xyz', 'Door', 0, 'sound', 'mic', 30)`
		)
		.run();
	const ids = db.raw.prepare(`SELECT service_id AS id FROM av_sundays`).all() as { id: string }[];
	for (const { id } of ids)
		for (const slot of ['trad:door:1', 'day:door:1', `${evening}:door:1`])
			put(db, id, slot, 'Jordan', '2099-01-01T00:00:00.000Z');
}

const READERS: Record<string, (db: D1Database) => Promise<unknown>> = {
	readComingRows: (db) => readComingRows(db, FROM)
};

afterEach(() => setCatalog(null));

describe('the two filters', () => {
	it('keeps every row the table can hold today but Photo and Video', async () => {
		const { db } = await hub();
		const n = (where: string) =>
			(
				db.raw.prepare(`SELECT count(*) AS n FROM assignments WHERE ${where}`).get() as {
					n: number;
				}
			).n;
		expect(n('1')).toBeGreaterThan(100);
		expect(n(avSeats())).toBe(n(`slot NOT IN ('photo', 'video')`));
		expect(n(rotaSeats())).toBe(n(avSeats()));
	});

	it("leaves out a hub-added team's job", async () => {
		const { db, evening } = await hub();
		const all = () =>
			db.raw
				.prepare(
					`SELECT service_id, slot, person FROM assignments
					 WHERE slot NOT IN ('photo', 'video') ORDER BY 1, 2`
				)
				.all() as object[];
		const before = all();
		otherTeams(db, evening);
		expect(all().length).toBeGreaterThan(before.length);
		const kept = db.raw
			.prepare(`SELECT service_id, slot, person FROM assignments WHERE ${avSeats()} ORDER BY 1, 2`)
			.all();
		expect(kept).toEqual(before);
	});
});

/** The same answer with the seats of job `door` taken out, however deep they sit. */
function noDoor(v: unknown): unknown {
	if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, noDoor(x)]));
	if (Array.isArray(v)) return v.map(noDoor);
	if (!v || typeof v !== 'object') return v;
	return Object.fromEntries(
		Object.entries(v)
			.filter(([k]) => k !== 'door' && !k.includes(':door:'))
			.map(([k, x]) => [k, noDoor(x)])
	);
}

describe.each<[string, (db: D1Database) => Promise<unknown>]>([
	['readAv', (db) => readAv(db)],
	['readAvHousekeeping', (db) => readAvHousekeeping(db)],
	['upcomingByJob', (db) => upcomingByJob(db, FROM)]
])('%s', (_, read) => {
	it("has another team's seats, and nothing else in its answer moves", async () => {
		const { db, evening } = await hub();
		const was = await read(db);
		otherTeams(db, evening);
		const now = await read(db);
		expect(now).not.toEqual(was);
		expect(noDoor(now)).toEqual(was);
	});
});

it("the stamp moves with another team's seats, so the mirror is written again", async () => {
	const { db, evening } = await hub();
	const was = await avStamp(db);
	otherTeams(db, evening);
	expect(await avStamp(db)).not.toBe(was);
});

describe.each(Object.keys(READERS))('%s', (name) => {
	const read = READERS[name];
	it('answers as it did before the filter', async () => {
		const { db } = await hub();
		const before = unfiltered(db);
		const was = await read(before.db);
		expect(before.cuts()).toBeGreaterThan(0);
		expect(await read(db)).toEqual(was);
	});

	it("does not move when another team's seats are in the table", async () => {
		const { db, evening } = await hub();
		const was = await read(db);
		otherTeams(db, evening);
		expect(await read(db)).toEqual(was);
	});
});

// The one reader with no team in it: a date is safe to take off only when nobody at all is on it.
describe('repeatViews (HELD_SQL)', () => {
	it("calls a date held when only a hub-added team's person is on it", async () => {
		const { db, evening } = await hub();
		const held = async () =>
			(await repeatViews(db, FROM)).flatMap((r) => r.dates.map((d) => d.held));
		expect(new Set(await held())).toEqual(new Set([false]));
		otherTeams(db, evening);
		expect(new Set(await held())).toEqual(new Set([true]));
	});
});

// seedAv (hubRows) writes, so each run gets its own copy of the same rota.
describe('seedAv (hubRows)', () => {
	it('copies a snapshot over the same days, with or without another team beside it', async () => {
		const was = await seedAv((await hub()).db, snap(), NOW);
		const three = await hub();
		otherTeams(three.db, three.evening);
		expect(await seedAv(three.db, snap(), NOW)).toEqual(was);
		// And again: nothing left to write.
		expect((await seedAv(three.db, snap(), NOW)).sundays).toBe(0);
	});
});

// The writers that pick seats by service: the same rows end up written, before and after.
describe('the Rota setup writes', () => {
	const table = (db: Db) =>
		db.raw.prepare(`SELECT service_id, slot, person, version FROM assignments ORDER BY 1, 2`).all();
	const jordan = (db: Db) =>
		db.raw
			.prepare(
				`SELECT service_id, slot, person, version FROM assignments WHERE person = 'Jordan' ORDER BY 1, 2`
			)
			.all();
	type Cat = Awaited<ReturnType<typeof loadCatalog>>;
	const steps = (key: string): ((cat: Cat) => Action)[] => {
		const by = 'Sam';
		const version = (cat: Cat) => cat.types.find((t) => t.key === key)!.version;
		const repeat = (rule: string) => (cat: Cat) =>
			({
				action: 'setServiceRepeat',
				by,
				key,
				version: version(cat),
				rule,
				from: '2026-01-11'
			}) as Action;
		return [
			repeat('monthly:1'),
			repeat('weekly'),
			() => ({ action: 'retireService', by, key, retired: true }),
			() => ({ action: 'retireService', by, key, retired: false }),
			() => ({
				action: 'setTypeJobs',
				by,
				team: 'av',
				type: key,
				counts: { sound: 2, camera: 1 },
				expected: { sound: 1, camera: 2 },
				scope: 'later',
				date: '2026-01-11'
			})
		];
	};
	/** Every step's answer and the whole table after it. */
	const runAll = async (raw: Db, db: D1Database, evening: string) => {
		const out: { answer: unknown; rows: unknown[] }[] = [];
		for (const step of steps(evening)) {
			const answer = await hubCatalogAction(db, step(await loadCatalog(raw)), NOW);
			out.push({ answer, rows: table(raw) });
		}
		return out;
	};

	it('write the same seats as before the filter', async () => {
		// The added service's key is made at random, so the two runs are compared with it named.
		const named = (v: unknown, key: string) =>
			JSON.parse(JSON.stringify(v).replaceAll(key, 'svcX'));
		const one = await hub();
		const old = unfiltered(one.db);
		const was = named(await runAll(one.db, old.db, one.evening), one.evening);
		expect(old.cuts()).toBeGreaterThan(0);
		setCatalog(null);
		const two = await hub();
		const now = named(await runAll(two.db, two.db, two.evening), two.evening);
		expect(now).toEqual(was);
		// They did something: each step went through and changed the table.
		expect((was as { answer: { ok: boolean } }[]).map((r) => r.answer.ok)).toEqual(
			Array(5).fill(true)
		);
		for (let i = 1; i < was.length; i++) expect(was[i].rows).not.toEqual(was[i - 1].rows);
	});

	it("never touch another team's seats", async () => {
		const { db, evening } = await hub();
		otherTeams(db, evening);
		const was = jordan(db);
		await runAll(db, db, evening);
		expect(jordan(db)).toEqual(was);
	});

	it('leave the six old jobs of the day as they were', async () => {
		const { db, evening, days } = await hub();
		const cells = () => dayRows(db.raw, 'WHERE service_id = ?', days[0].id)[0];
		const was = cells();
		otherTeams(db, evening);
		expect(cells()).toEqual(was);
	});
});
