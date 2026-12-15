// Slice 6, part two (docs/TEAMS-AS-DATA-AUDIT.md, migration 0241): Photo and Video move from
// `creative_slots` into `assignments`. The rota, the calendar feeds and the emails read the same
// before and after; for one release the two tables cannot drift; a backup from either side restores.
// Nothing is sent: the emails are only built. Placeholder names only.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { restoreSql, withCreativeSeats, type Row } from '#lib/backup-format.js';
import { setCatalog } from '#lib/catalog.js';
import type { Snapshot } from '#lib/rota-types.js';
import { avStamp, readAv } from './av-rota';
import { creativeSeats } from './av-seats-sql';
import { buildFeed } from './calendar-feed';
import { loadCatalog, upcomingByJob } from './catalog';
import { creativeStamp, readCreative } from './creative-rota';
import { loadWeek } from './creative-mail';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, servicesInRange } from './db';
import { buildEmailFor } from './email-preview-data';
import { HELD_SQL } from './repeats';
import { seedRota } from './rota-seed.testutil';
import { callAction } from './sheet';
import { refreshMirror } from './sync';

const MOVE = '0241_creative_seats.sql';
const sqlOf = (f: string) => readFileSync(join(process.cwd(), 'migrations', f), 'utf8');
const NOW = new Date('2026-11-18T15:00:00Z');
const TODAY = '2026-11-18';
type Db = ReturnType<typeof memoryD1>;

const all = (raw: DatabaseSync, sql: string) => raw.prepare(sql).all() as Row[];
const OLD = `SELECT service_id, slot, person FROM creative_slots ORDER BY 1, 2`;
const NEW = `SELECT service_id, slot, person FROM assignments WHERE ${creativeSeats()} ORDER BY 1, 2`;
const inStep = (raw: DatabaseSync) => expect(all(raw, NEW)).toEqual(all(raw, OLD));

/** The readers as they were, for a database from before the move: the old table, by its columns. */
function oldReads(db: Db): D1Database {
	const was = (sql: string) =>
		sql
			.replaceAll(`FROM assignments WHERE ${creativeSeats()}`, 'FROM creative_slots')
			.replace(
				/max\(changed_at\), ''\) FROM creative_slots/g,
				`max(updated_at), '') FROM creative_slots`
			)
			.replace(
				/SELECT a\.slot AS slot, ifnull[\s\S]*LEFT JOIN services[\s\S]*/,
				`SELECT slot, date FROM creative_slots WHERE date > ?1 AND trim(person) NOT IN ('', '—')`
			)
			.replace(
				/^SELECT service_id FROM assignments\s+WHERE person[^\n]*\n/,
				(m) => `${m}UNION ${m.replace('assignments', 'creative_slots')}`
			);
	return new Proxy(db, {
		get: (t, k) => {
			if (k === 'prepare') return (sql: string) => t.prepare(was(sql));
			const v = Reflect.get(t, k) as unknown;
			return typeof v === 'function' ? v.bind(t) : v;
		}
	});
}

/** A seeded hub put back to the day before the move: 0241 undone, Photo and Video in one table. */
async function before() {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	for (const t of all(
		db.raw,
		`SELECT name FROM sqlite_master WHERE type = 'trigger'
		 AND (name LIKE 'creative_slots_seats_%' OR name LIKE 'assignments_creative_%')`
	))
		db.raw.exec(`DROP TRIGGER ${t.name}`);
	db.raw.exec(`DELETE FROM assignments WHERE ${creativeSeats()}`);
	return db;
}

/** Everything people see of the rota: the stored copy, every feed, the emails, the job counts. */
async function seen(db: D1Database, raw: DatabaseSync) {
	const state = await readCreative(db);
	const stamps = [await creativeStamp(db), await avStamp(db)];
	const av = await readAv(db);
	const ids = JSON.stringify(
		all(raw, `SELECT service_id FROM av_sundays`).map((r) => r.service_id)
	);
	const held = (await db.prepare(HELD_SQL).bind(ids).all<Row>()).results
		.map((r) => r.service_id)
		.sort();
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
	const rota = all(raw, `SELECT * FROM services ORDER BY sort, id`);
	const services = await servicesInRange(db, '2026-01-01', '2027-12-31');
	const feeds: Record<string, string | null> = {};
	const emails: Record<string, unknown> = {};
	for (const p of await listPeople(db)) {
		feeds[p.rota] = await buildFeed(db, p.rota, TODAY, NOW, 'https://hub.example');
		for (const row of services)
			if (Object.values(row.slots).includes(p.rota))
				emails[`${p.rota} ${row.id}`] = await buildEmailFor(
					db,
					{} as never,
					{
						person: p.rota,
						kind: 'friday',
						row,
						today: TODAY,
						url: new URL('https://hub.example'),
						links: {}
					} as never
				);
	}
	return {
		slots: [...state.slots].sort(),
		stamps,
		av: [...av.sundays].map(([id, r]) => [id, { ...r }]),
		held,
		rota,
		feeds,
		emails,
		week: await loadWeek(db, '2026-11-18'),
		counts: await upcomingByJob(db, '2026-01-01')
	};
}

// A calendar file carries the second it was made, so two builds are compared with the clock held.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
afterEach(() => {
	vi.useRealTimers();
	setCatalog(null);
});

describe('the move', () => {
	it('copies every row with its own time and name, and changes nothing else', async () => {
		const db = await before();
		const old = all(db.raw, `SELECT * FROM creative_slots ORDER BY service_id, slot`);
		const av = all(db.raw, `SELECT * FROM assignments ORDER BY service_id, slot`);
		expect(old.length).toBeGreaterThan(10);
		db.raw.exec(sqlOf(MOVE));
		expect(all(db.raw, `SELECT * FROM creative_slots ORDER BY service_id, slot`)).toEqual(old);
		const now = all(db.raw, `SELECT * FROM assignments ORDER BY service_id, slot`);
		const moved = now.filter((r) => r.slot === 'photo' || r.slot === 'video');
		expect(now.filter((r) => !moved.includes(r))).toEqual(av);
		expect(moved).toEqual(
			old.map((r) => ({
				service_id: r.service_id,
				slot: r.slot,
				person: r.person,
				version: 1,
				changed_at: r.updated_at,
				changed_by: r.updated_by
			}))
		);
	});

	it('reads the same: the rota, every calendar feed, every email and the counts', async () => {
		const db = await before();
		await loadCatalog(db);
		const was = await seen(oldReads(db), db.raw);
		expect(was.slots.some(([, p]) => p && p !== '—')).toBe(true);
		expect(Object.values(was.feeds).some((f) => f?.includes('Photo'))).toBe(true);
		expect(Object.keys(was.emails).length).toBeGreaterThan(5);
		expect(was.week.slots.length).toBeGreaterThan(0);
		db.raw.exec(sqlOf(MOVE));
		expect(await seen(db, db.raw)).toEqual(was);
	});
});

describe('while both tables are kept', () => {
	const move = (db: Db, value: string, expected?: string) =>
		callAction({ DB: db } as never, {
			action: 'setSlot',
			by: 'Sam',
			id: '2026-11-22',
			slot: 'photo',
			value,
			...(expected === undefined ? {} : { expected })
		});
	const row = (db: Db) =>
		all(
			db.raw,
			`SELECT person, version FROM assignments WHERE service_id = '2026-11-22' AND slot = 'photo'`
		)[0];

	it('a write in the hub reaches the old table, once', async () => {
		const db = memoryD1();
		await seedRota(db);
		const { version } = row(db) as { version: number };
		expect(await move(db, '', 'Casey')).toEqual({ ok: true, version: 'hub' });
		expect(row(db)).toEqual({ person: '', version: version + 1 });
		inStep(db.raw);
		// Someone else got there first: refused with who is there now, and nothing written.
		expect(await move(db, '', 'Casey')).toMatchObject({ ok: false, reason: 'stale', current: '' });
		expect(row(db)).toEqual({ person: '', version: version + 1 });
	});

	it('a write by the Worker from before the move reaches the new one', async () => {
		const db = memoryD1();
		await seedRota(db);
		db.raw.exec(`UPDATE creative_slots SET person = 'Morgan', updated_at = 't9', updated_by = 'Pat'
			WHERE service_id = '2026-11-22' AND slot = 'photo' AND person = 'Casey'`);
		db.raw.exec(`INSERT INTO creative_slots (service_id, date, slot, person, updated_at, updated_by)
			VALUES ('2030-01-06', '2030-01-06', 'video', 'Casey', 't9', 'Pat') ON CONFLICT (service_id, slot) DO NOTHING`);
		expect((await readCreative(db)).slots.get('2026-11-22|photo')).toBe('Morgan');
		expect((await readCreative(db)).slots.get('2030-01-06|video')).toBe('Casey');
		inStep(db.raw);
	});

	it('an AV seat, a second Photo and another table never cross over', async () => {
		const db = memoryD1();
		await seedRota(db);
		const n = all(db.raw, OLD).length;
		for (const slot of ['tradSound', 'day:photo:2'])
			db.raw
				.prepare(
					`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
					 VALUES ('2026-11-22', ?, 'Pat', 't9', 'Pat')`
				)
				.run(slot);
		expect(all(db.raw, OLD)).toHaveLength(n);
	});
});

// 0242: an id is not always a date (a repeat service is `rep` and hex).
describe('the date beside a seat', () => {
	const ID = 'rep1a2b3c4d';
	const seat = (db: Db, person: string) =>
		db.raw
			.prepare(
				`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
				 VALUES (?, 'photo', ?, 't9', 'Pat') ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person`
			)
			.run(ID, person);
	const dates = (db: Db) =>
		all(db.raw, `SELECT date, person FROM creative_slots WHERE service_id = '${ID}'`);
	const day = (db: Db, date: string) =>
		db.raw.exec(`INSERT INTO av_sundays (service_id, date, changed_at, changed_by)
			VALUES ('${ID}', '${date}', 't9', 'Pat')`);

	it('comes from the day, for a service whose id is not a date', async () => {
		const db = memoryD1();
		await seedRota(db);
		const was = (await upcomingByJob(db, TODAY)).photo ?? 0;
		day(db, '2030-01-09');
		seat(db, 'Casey');
		expect(dates(db)).toEqual([{ date: '2030-01-09', person: 'Casey' }]);
		seat(db, 'Morgan');
		expect(dates(db)).toEqual([{ date: '2030-01-09', person: 'Morgan' }]);
		expect((await upcomingByJob(db, TODAY)).photo).toBe(was + 1);
	});

	it('a past one is never counted as to come', async () => {
		const db = memoryD1();
		await seedRota(db);
		const was = await upcomingByJob(db, TODAY);
		day(db, '2020-01-08');
		seat(db, 'Casey');
		expect(await upcomingByJob(db, TODAY)).toEqual(was);
	});

	it('comes from the rota mirror when there is no day, and a seat with neither is not counted', async () => {
		const db = memoryD1();
		await seedRota(db);
		const was = await upcomingByJob(db, TODAY);
		seat(db, 'Casey');
		seat(db, 'Morgan');
		expect(dates(db)).toEqual([]);
		expect(await upcomingByJob(db, TODAY)).toEqual(was);
		db.raw.exec(`INSERT INTO services (id, date, sort) VALUES ('${ID}', '2030-01-09', 1)`);
		seat(db, 'Casey');
		expect(dates(db)).toEqual([{ date: '2030-01-09', person: 'Casey' }]);
		expect((await upcomingByJob(db, TODAY)).photo).toBe((was.photo ?? 0) + 1);
	});

	it('every service a seat can be written to has a day with a real date', async () => {
		const db = memoryD1();
		await seedRota(db);
		expect(
			all(
				db.raw,
				`SELECT s.id FROM services s LEFT JOIN av_sundays d ON d.service_id = s.id
				 WHERE d.date IS NULL OR d.date IS NOT s.date
				    OR d.date NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`
			)
		).toEqual([]);
	});

	it('0242 runs twice without complaint and changes no row', async () => {
		const db = memoryD1();
		await seedRota(db);
		const read = () => [
			all(db.raw, `SELECT * FROM assignments ORDER BY 1, 2`),
			all(db.raw, `SELECT * FROM creative_slots ORDER BY 1, 3`)
		];
		const was = read();
		for (let i = 0; i < 2; i++) db.raw.exec(sqlOf('0242_creative_seat_dates.sql'));
		expect(read()).toEqual(was);
		expect(
			all(
				db.raw,
				`SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'assignments_creative_%'`
			)
		).toHaveLength(2);
	});
});

describe('backups', () => {
	const COLS = ['service_id', 'slot', 'person', 'version', 'changed_at', 'changed_by'];
	const PK = ['service_id', 'slot'];
	const dump = (raw: DatabaseSync, t: string) =>
		all(raw, `SELECT * FROM ${t} ORDER BY service_id, slot`);
	const restore = (raw: DatabaseSync, seats: Row[], creative: Row[]) => {
		const sql = restoreSql(
			[
				{ name: 'assignments', pk: PK, columns: COLS, parents: [], rows: seats },
				{
					name: 'creative_slots',
					pk: PK,
					columns: Object.keys(creative[0]),
					parents: [],
					rows: creative
				}
			],
			true
		);
		raw.exec(`BEGIN; ${sql.join('\n')} COMMIT;`);
	};

	it('one from after the move comes back exactly', async () => {
		const db = memoryD1();
		await seedRota(db);
		const seats = dump(db.raw, 'assignments');
		const creative = dump(db.raw, 'creative_slots');
		expect(withCreativeSeats(seats, creative)).toBe(seats);
		const target = memoryD1();
		restore(target.raw, seats, creative);
		expect(dump(target.raw, 'assignments')).toEqual(seats);
		expect(dump(target.raw, 'creative_slots')).toEqual(creative);
		// Again, over itself.
		restore(target.raw, seats, creative);
		expect(dump(target.raw, 'assignments')).toEqual(seats);
	});

	it('one from before it puts Photo and Video in both', async () => {
		const db = await before();
		const seats = dump(db.raw, 'assignments');
		const creative = dump(db.raw, 'creative_slots');
		expect(seats.some((r) => r.slot === 'photo')).toBe(false);
		const target = memoryD1();
		restore(target.raw, withCreativeSeats(seats, creative), creative);
		expect(dump(target.raw, 'creative_slots')).toEqual(creative);
		expect(dump(target.raw, 'assignments')).toHaveLength(seats.length + creative.length);
		inStep(target.raw);
	});

	it('every migration runs on an empty database too', () => {
		const raw = new DatabaseSync(':memory:');
		for (const f of readdirSync(join(process.cwd(), 'migrations')).sort()) raw.exec(sqlOf(f));
		expect(all(raw, NEW)).toEqual([]);
	});
});
