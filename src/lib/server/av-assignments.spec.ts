// Assignment rows (migrations 0222 and 0225, docs/REFERENCE.md "AV rota in the hub"): the fill from
// the six job columns, those columns and their triggers going, and restores.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { OLD_JOB_COLUMNS, readOldSundays, restoreSql } from '#lib/backup-format.js';
import { SERVICE_SLOT_KEYS, SLOT_COLUMNS, type Snapshot } from '#lib/rota-types.js';
import { hubAvAction } from './av-rota.js';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { seedRota } from './rota-seed.testutil.js';

const MIGRATION = '0222_assignments.sql';
const DROP = '0225_drop_job_columns.sql';
const sql = (f: string) => readFileSync(join(process.cwd(), 'migrations', f), 'utf8');

/** Every (service, seat, person) as the columns say it, and as the rows say it. */
function both(raw: DatabaseSync) {
	const days = raw.prepare(`SELECT * FROM av_sundays`).all() as Record<string, string>[];
	const columns = days
		.flatMap((d) =>
			SERVICE_SLOT_KEYS.map((k) => `${d.service_id}|${k}|${d[SLOT_COLUMNS[k]] ?? ''}`)
		)
		.sort();
	const rows = (
		raw.prepare(`SELECT service_id, slot, person FROM assignments`).all() as Record<
			string,
			string
		>[]
	)
		.map((r) => `${r.service_id}|${r.slot}|${r.person}`)
		.sort();
	return { columns, rows };
}
const inStep = (raw: DatabaseSync) => {
	const { columns, rows } = both(raw);
	expect(rows).toEqual(columns);
};
/** A database migrated up to, not including, `stop`. */
function upTo(stop: string) {
	const raw = new DatabaseSync(':memory:');
	for (const f of readdirSync(join(process.cwd(), 'migrations')).sort()) {
		if (f === stop) break;
		raw.exec(sql(f));
	}
	return raw;
}

const DAY = `INSERT INTO av_sundays (service_id, date, trad_stream, trad_sound, cont_pro, changed_at, changed_by)
	VALUES ('2026-12-20', '2026-12-20', 'Sam', '—', 'Pat', 't0', 'import')`;

describe('filling the rows from the columns', () => {
	it('gives every Sunday, archived ones too, one row per job', () => {
		const raw = upTo(MIGRATION);
		raw.exec(DAY);
		raw.exec(`INSERT INTO av_sundays (service_id, date, cont_sound, changed_at, changed_by, archived_at)
			VALUES ('2026-12-13', '2026-12-13', 'Jordan', 't0', 'import', 't1')`);
		raw.exec(sql(MIGRATION));
		expect(both(raw).rows).toHaveLength(12);
		inStep(raw);
	});
});

const columnsOf = (raw: DatabaseSync) =>
	raw
		.prepare(`PRAGMA table_info(av_sundays)`)
		.all()
		.map((c) => c.name as string);
const triggers = (raw: DatabaseSync) =>
	raw
		.prepare(
			`SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name IN ('av_sundays', 'assignments')`
		)
		.all();
const table = (raw: DatabaseSync, name: string, pk: string[]) => {
	const rows = raw.prepare(`SELECT * FROM ${name} ORDER BY 1, 2`).all() as Record<string, string>[];
	return { name, pk, columns: Object.keys(rows[0]), parents: [], rows };
};
const seat = (raw: DatabaseSync, slot: string, person: string, day = '2026-12-20') =>
	raw
		.prepare(
			`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
			 VALUES (?, ?, ?, 't0', 'import')`
		)
		.run(day, slot, person);

describe('dropping the columns', () => {
	it('leaves av_sundays with none of the six, no triggers, and every row where it was', () => {
		const raw = upTo(DROP);
		raw.exec(DAY);
		expect(triggers(raw)).toHaveLength(4);
		const before = table(raw, 'assignments', []).rows;
		expect(before).toHaveLength(6);
		raw.exec(sql(DROP));
		for (const col of Object.keys(OLD_JOB_COLUMNS)) expect(columnsOf(raw)).not.toContain(col);
		expect(triggers(raw)).toEqual([]);
		expect(table(raw, 'assignments', []).rows).toEqual(before);
		// The whole chain of migrations ends the same way.
		const whole = memoryD1().raw;
		expect(columnsOf(whole)).toEqual(columnsOf(raw));
		// (0241 adds two of its own, for Photo and Video: creative-seats.spec.ts.)
		expect(triggers(whole)).toEqual([
			{ name: 'assignments_creative_ai' },
			{ name: 'assignments_creative_au' }
		]);
	});
});

const PLAIN_DAY = `INSERT INTO av_sundays (service_id, date, changed_at, changed_by)
	VALUES ('2026-12-20', '2026-12-20', 't0', 'import')`;

describe('restoring a backup from before the columns went', () => {
	const OLD_DAY = {
		service_id: '2026-12-20',
		date: '2026-12-20',
		trad_stream: 'Sam',
		trad_sound: '—',
		trad_pro: '',
		trad_camera: 'Jordan',
		cont_sound: '',
		cont_pro: 'Pat',
		changed_at: 't1',
		changed_by: 'Sam'
	};

	it('puts its jobs into assignments and leaves every other seat row alone', () => {
		const { raw } = memoryD1();
		raw.exec(PLAIN_DAY);
		for (const k of SERVICE_SLOT_KEYS) seat(raw, k, 'Riley');
		seat(raw, 'trad:camera:2', 'Lee');
		seat(raw, 'tradStream', 'Casey', '2026-12-27');
		const { days, seats } = readOldSundays([OLD_DAY]);
		expect(days).toEqual([
			{
				service_id: '2026-12-20',
				date: '2026-12-20',
				changed_at: 't1',
				changed_by: 'Sam'
			}
		]);
		restoreSql(
			[
				{
					name: 'av_sundays',
					pk: ['service_id'],
					columns: Object.keys(days[0]),
					parents: [],
					rows: days
				},
				{
					name: 'assignments',
					pk: ['service_id', 'slot'],
					columns: Object.keys(seats[0]),
					parents: [],
					rows: seats,
					keep: true
				}
			],
			true
		).forEach((s) => raw.exec(s));
		const got = raw
			.prepare(`SELECT service_id, slot, person, version, changed_at, changed_by FROM assignments`)
			.all()
			.map(
				(r) => `${r.service_id}|${r.slot}|${r.person}|${r.version}|${r.changed_at}|${r.changed_by}`
			)
			.sort();
		expect(got).toEqual(
			[
				...Object.entries(OLD_JOB_COLUMNS).map(
					([col, slot]) => `2026-12-20|${slot}|${OLD_DAY[col as keyof typeof OLD_DAY]}|1|t1|Sam`
				),
				'2026-12-20|trad:camera:2|Lee|1|t0|import',
				'2026-12-27|tradStream|Casey|1|t0|import'
			].sort()
		);
		expect(raw.prepare(`SELECT changed_at FROM av_sundays`).all()).toEqual([{ changed_at: 't1' }]);
	});
});

describe('a whole restore', () => {
	it('brings back each row with its version and time, whatever order it is given', () => {
		const { raw } = memoryD1();
		raw.exec(PLAIN_DAY);
		seat(raw, 'tradStream', 'Sam');
		seat(raw, 'contPro', 'Pat');
		raw.exec(`UPDATE assignments SET version = 5, changed_at = 't5' WHERE slot = 'tradStream'`);
		const backup = [
			table(raw, 'assignments', ['service_id', 'slot']),
			table(raw, 'av_sundays', ['service_id'])
		];
		raw.exec(`UPDATE assignments SET person = 'Jordan' WHERE slot = 'tradStream'`);
		seat(raw, 'contSound', 'Lee');
		restoreSql(backup, true).forEach((s) => raw.exec(s));
		expect(table(raw, 'assignments', []).rows).toEqual(backup[0].rows);
		expect(table(raw, 'av_sundays', []).rows).toEqual(backup[1].rows);
	});
});

describe('through the hub', () => {
	const ready = async () => {
		const db = memoryD1();
		await seedRota(db, fixture as unknown as Snapshot);
		return db;
	};
	const row = (db: Awaited<ReturnType<typeof ready>>, id: string, slot: string) =>
		db.raw
			.prepare(`SELECT person, version FROM assignments WHERE service_id = ? AND slot = ?`)
			.get(id, slot) as { person: string; version: number };

	it('writes the row, the day version and one history line', async () => {
		const db = await ready();
		const id = '2026-12-20';
		const before = db.raw
			.prepare(`SELECT version FROM av_sundays WHERE service_id = ?`)
			.get(id) as { version: number };
		const was = row(db, id, 'contPro');
		const res = await hubAvAction(db, {
			action: 'setSlot',
			by: 'Sam',
			id,
			slot: 'contPro',
			value: '—'
		});
		expect(res).toMatchObject({ ok: true });
		expect(row(db, id, 'contPro')).toEqual({ person: '—', version: was.version + 1 });
		expect(db.raw.prepare(`SELECT version FROM av_sundays WHERE service_id = ?`).get(id)).toEqual({
			version: before.version + 1
		});
		expect(
			db.raw.prepare(`SELECT field, new_value FROM av_history WHERE source = 'hub'`).all()
		).toEqual([{ field: 'cont_pro', new_value: '—' }]);
	});
});
