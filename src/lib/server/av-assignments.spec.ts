// Assignment rows (migration 0222, docs/REFERENCE.md "AV rota in the hub"): the fill from the six
// job columns, the triggers that keep the two in step for one release, and restores.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { insertSql, restoreSql } from '#lib/backup-format.js';
import { SERVICE_SLOT_KEYS, SLOT_COLUMNS, type Snapshot } from '#lib/rota-types.js';
import { hubAvAction, readAv } from './av-rota.js';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { seedRota } from './rota-seed.testutil.js';

const MIGRATION = '0222_assignments.sql';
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

const DAY = `INSERT INTO av_sundays (service_id, date, trad_stream, trad_sound, cont_pro, changed_at, changed_by)
	VALUES ('2026-12-20', '2026-12-20', 'Sam', '—', 'Pat', 't0', 'import')`;

describe('filling the rows from the columns', () => {
	it('gives every Sunday, archived ones too, one row per job', () => {
		const raw = new DatabaseSync(':memory:');
		for (const f of readdirSync(join(process.cwd(), 'migrations')).sort()) {
			if (f === MIGRATION) break;
			raw.exec(sql(f));
		}
		raw.exec(DAY);
		raw.exec(`INSERT INTO av_sundays (service_id, date, cont_sound, changed_at, changed_by, archived_at)
			VALUES ('2026-12-13', '2026-12-13', 'Jordan', 't0', 'import', 't1')`);
		raw.exec(sql(MIGRATION));
		expect(both(raw).rows).toHaveLength(12);
		inStep(raw);
	});
});

describe('kept in step while the columns are still there', () => {
	const fresh = () => {
		const { raw } = memoryD1();
		raw.exec(DAY);
		return raw;
	};

	it('a new day gets its rows', () => {
		const raw = fresh();
		expect(both(raw).rows).toHaveLength(6);
		inStep(raw);
	});

	it('a column write (the old Worker, a rollback) moves the row and its version', () => {
		const raw = fresh();
		raw.exec(
			`UPDATE av_sundays SET trad_sound = 'Jordan', changed_at = 't2' WHERE service_id = '2026-12-20'`
		);
		inStep(raw);
		expect(
			raw
				.prepare(`SELECT person, version, changed_at FROM assignments WHERE slot = 'tradSound'`)
				.get()
		).toEqual({ person: 'Jordan', version: 2, changed_at: 't2' });
	});

	it('a row write moves the column', () => {
		const raw = fresh();
		raw.exec(`UPDATE assignments SET person = 'Jordan' WHERE slot = 'contSound'`);
		inStep(raw);
	});

	it('a seat with no column leaves the columns alone', () => {
		const raw = fresh();
		raw.exec(`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
			VALUES ('2026-12-20', 'trad:camera:2', 'Sam', 't2', 'Sam')`);
		expect(both(raw).columns).toHaveLength(6);
		expect(both(raw).rows).toHaveLength(7);
	});

	it('a restore puts both back, with a backup from before the rows or after', () => {
		const raw = fresh();
		const day = raw.prepare(`SELECT * FROM av_sundays`).get() as Record<string, string>;
		const seats = raw.prepare(`SELECT * FROM assignments`).all() as Record<string, string>[];
		const put = (table: string, row: Record<string, string>) =>
			insertSql(table, [], Object.keys(row), row).forEach((s) => raw.exec(s));
		const change = () =>
			raw.exec(`UPDATE av_sundays SET trad_stream = 'Jordan' WHERE service_id = '2026-12-20'`);

		// Old backup: only the day rows.
		change();
		raw.exec(`DELETE FROM av_sundays`);
		put('av_sundays', day);
		inStep(raw);
		expect(both(raw).rows).toContain('2026-12-20|tradStream|Sam');

		// New backup: both tables, restored whole, in either order.
		for (const order of ['days first', 'rows first']) {
			change();
			raw.exec(`DELETE FROM assignments; DELETE FROM av_sundays`);
			if (order === 'days first') put('av_sundays', day);
			for (const s of seats) put('assignments', s);
			if (order === 'rows first') put('av_sundays', day);
			inStep(raw);
			expect(both(raw).rows).toContain('2026-12-20|tradStream|Sam');
		}
	});
});

describe('a whole restore', () => {
	it('brings back each row with its version and time, days first whatever order it is given', () => {
		const { raw } = memoryD1();
		raw.exec(DAY);
		raw.exec(`UPDATE assignments SET version = 5, changed_at = 't5' WHERE slot = 'tradStream'`);
		const table = (name: string, pk: string[]) => {
			const rows = raw.prepare(`SELECT * FROM ${name} ORDER BY 1, 2`).all() as Record<
				string,
				string
			>[];
			return { name, pk, columns: Object.keys(rows[0]), parents: [], rows };
		};
		const backup = [
			table('assignments', ['service_id', 'slot']),
			table('av_sundays', ['service_id'])
		];
		raw.exec(`UPDATE av_sundays SET trad_stream = 'Jordan' WHERE service_id = '2026-12-20'`);
		restoreSql(backup, true).forEach((s) => raw.exec(s));
		expect(table('assignments', []).rows).toEqual(backup[0].rows);
		inStep(raw);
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

	it('reads the rows, not the columns', async () => {
		const db = await ready();
		const id = '2026-12-20';
		// Break the sync on purpose, so the two can disagree.
		db.raw.exec(`DROP TRIGGER av_sundays_slots_au`);
		db.raw.exec(`UPDATE av_sundays SET cont_pro = 'Riley' WHERE service_id = '${id}'`);
		const seat = row(db, id, 'contPro').person;
		expect((await readAv(db)).sundays.get(id)?.cont_pro).toBe(seat);
		expect(seat).not.toBe('Riley');
	});

	it('writes the row, the column, the day version and one history line', async () => {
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
		inStep(db.raw);
	});
});
