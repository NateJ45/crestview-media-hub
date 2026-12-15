// The daily backup and its restore (docs/BACKUPS.md): every app-owned table goes out and
// comes back exactly, new tables are picked up by themselves, the Sheet's copies are left
// out, old backups are pruned, and a failure is recorded without throwing. Placeholder
// data only.
import { readdirSync, readFileSync } from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import {
	DERIVED_TABLES,
	EPHEMERAL_TABLES,
	MIRROR_TABLES,
	diffRows,
	discoverTables,
	parseNdjson,
	prunePlan,
	readRows,
	restoreSql,
	type Manifest,
	type Reader,
	type Row,
	type TableRestore
} from '#lib/backup-format.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { RETRY_MS, STUCK_MS, backupStatus, maybeBackup, runBackup } from './backup';

/** An in-memory stand-in for the parts of R2 the backup uses. */
function memoryBucket() {
	const store = new Map<string, Uint8Array>();
	const api = {
		store,
		async put(key: string, body: string | Uint8Array) {
			store.set(key, typeof body === 'string' ? new TextEncoder().encode(body) : body.slice());
		},
		async get(key: string) {
			const b = store.get(key);
			return b ? { text: async () => new TextDecoder().decode(b) } : null;
		},
		async delete(keys: string | string[]) {
			for (const k of [keys].flat()) store.delete(k);
		},
		async list({ prefix = '', cursor }: { prefix?: string; cursor?: string } = {}) {
			const keys = [...store.keys()].filter((k) => k.startsWith(prefix)).sort();
			const at = Number(cursor ?? 0);
			// Two at a time, so paging is exercised.
			return {
				objects: keys
					.slice(at, at + 2)
					.map((key) => ({ key, size: store.get(key)!.length, etag: `e-${key}` })),
				truncated: at + 2 < keys.length,
				cursor: String(at + 2)
			};
		}
	};
	return api as unknown as R2Bucket & { store: Map<string, Uint8Array> };
}

type Col = { name: string; type: string; pk: number; notnull: number };
const columnsOf = (raw: DatabaseSync, t: string) =>
	raw.prepare(`PRAGMA table_info("${t}")`).all() as unknown as Col[];

const tableNames = (raw: DatabaseSync) =>
	(
		raw.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]
	).map((r) => r.name);

/** Awkward text: quotes, a semicolon, a comment marker, line ends, a NUL and an emoji. */
const AWKWARD = `it's "x"; -- not a comment\r\nBEGIN TRANSACTION;\nnul:\0 end 🎬`;

/** A value for a column that satisfies the schema's CHECK lists. */
function sample(table: string, col: Col, n: number, sql: string): unknown {
	const list = new RegExp(`${col.name}\\s+\\w+[^,]*CHECK \\(${col.name} IN \\(([^)]*)\\)`).exec(
		sql
	);
	if (list) {
		const first = list[1].split(',')[0].trim();
		return first.startsWith("'") ? first.slice(1, -1) : Number(first);
	}
	// A clip ends after it starts (social_clips CHECK end_s > start_s).
	if (table === 'social_clips' && col.name === 'end_s') return n + 100;
	if (/blob/i.test(col.type)) return new Uint8Array([0, 1, 2, 255, 39, 59, n]);
	if (/int/i.test(col.type)) return n;
	if (/real/i.test(col.type)) return n + 0.25;
	return col.notnull || col.pk || n === 1 ? `${table}.${col.name}.${n} ${AWKWARD}` : null;
}

/** Two rows in every table that is backed up, plus the parents they point at. */
async function seed(db: ReturnType<typeof memoryD1>) {
	db.raw.exec('PRAGMA foreign_keys = OFF');
	for (const t of await discoverTables(db)) {
		const sql = (
			db.raw.prepare(`SELECT sql FROM sqlite_master WHERE name = ?`).get(t.name) as {
				sql: string;
			}
		).sql.replace(/\s+/g, ' ');
		const cols = columnsOf(db.raw, t.name);
		for (const n of [1, 2]) {
			const links = db.raw.prepare(`PRAGMA foreign_key_list("${t.name}")`).all() as unknown as {
				table: string;
				from: string;
				to: string;
			}[];
			const values = cols.map((c) => {
				const link = links.find((l) => l.from === c.name);
				if (!link) return sample(t.name, c, n, sql);
				// Point at the same row number in the parent.
				const parent = columnsOf(db.raw, link.table).find((p) => p.name === link.to)!;
				return sample(link.table, parent, n, '');
			});
			db.raw
				.prepare(
					`INSERT OR REPLACE INTO "${t.name}" (${cols.map((c) => `"${c.name}"`).join(',')})
					 VALUES (${cols.map(() => '?').join(',')})`
				)
				.run(...(values as never[]));
		}
	}
	db.raw.exec('PRAGMA foreign_keys = ON');
}

/** Each row of a table with each value's type and exact bytes. */
function exact(raw: DatabaseSync, t: string): string[] {
	const cols = columnsOf(raw, t);
	const select = cols
		.map((c) => `typeof("${c.name}") || ':' || hex("${c.name}")`)
		.join(` || '|' || `);
	return (raw.prepare(`SELECT ${select} AS r FROM "${t}"`).all() as { r: string }[])
		.map((x) => x.r)
		.sort();
}

async function readBack(bucket: ReturnType<typeof memoryBucket>, m: Manifest) {
	const out: TableRestore[] = [];
	for (const t of m.tables) {
		const rows: Row[] = [];
		for (const f of t.files) rows.push(...parseNdjson(await (await bucket.get(f.key))!.text()));
		out.push({ name: t.name, pk: t.pk, columns: t.columns, parents: t.parents, rows });
	}
	return out;
}

function run(raw: DatabaseSync, statements: string[]) {
	raw.exec('BEGIN');
	for (const s of statements) raw.exec(s);
	raw.exec('COMMIT');
}

// 09:30 in New York.
const NOW = new Date('2026-11-29T14:30:00Z');
let db: ReturnType<typeof memoryD1>;
let bucket: ReturnType<typeof memoryBucket>;

beforeEach(async () => {
	db = memoryD1();
	bucket = memoryBucket();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

describe('what is backed up', () => {
	it('takes every table, the rota mirror included, except the short-lived sign-in ones', async () => {
		const names = (await discoverTables(db)).map((t) => t.name);
		// The library's and the search's full-text tables (virtual tables and their parts) are rebuilt.
		const skipped = tableNames(db.raw).filter(
			(n) => !names.includes(n) && !n.startsWith('library_fts') && !n.startsWith('search_fts')
		);
		expect(skipped.sort()).toEqual(
			[...EPHEMERAL_TABLES, ...DERIVED_TABLES, 'sqlite_sequence'].sort()
		);
		for (const t of [
			...MIRROR_TABLES,
			'av_people',
			'av_leaders',
			'av_draft',
			'places',
			'service_types',
			'jobs',
			'job_history',
			'type_jobs',
			'catalogue_history',
			'creative_slots',
			'assignments',
			'confirmations',
			'enquiries',
			'documents',
			'wiki_assets',
			'team_members',
			'teams',
			'team_features',
			'nav_prefs',
			'user',
			'passkey'
		]) {
			expect(names).toContain(t);
		}
	});

	it('lists as mirror tables exactly the ones a sync replaces', async () => {
		await seed(db);
		const before = new Map(tableNames(db.raw).map((t) => [t, exact(db.raw, t).join()]));
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		const mirror = new Set<string>(MIRROR_TABLES);
		for (const t of (await discoverTables(db)).map((x) => x.name).filter((n) => !mirror.has(n))) {
			expect(exact(db.raw, t).join(), t).toBe(before.get(t));
		}
	});

	it('picks up a table a later migration adds, with no change to the code', async () => {
		db.raw.exec(`CREATE TABLE later_notes (rota TEXT PRIMARY KEY, bio TEXT);
			INSERT INTO later_notes VALUES ('Sam', 'hello')`);
		const m = await runBackup(db, bucket, NOW);
		expect(m.tables.find((t) => t.name === 'later_notes')).toMatchObject({ rows: 1 });
		expect(bucket.store.has('backups/2026-11-29/later_notes.ndjson')).toBe(true);
		expect(m.tables.map((t) => t.name)).toContain('people');
	});

	it('reads a large table a page at a time and keeps every row once', async () => {
		const add = db.raw.prepare(`INSERT INTO audit (at, who, action) VALUES ('a', 'b', 'c')`);
		for (let i = 0; i < 1203; i++) add.run();
		const t = (await discoverTables(db)).find((x) => x.name === 'audit')!;
		const pages: number[] = [];
		const ids = new Set<unknown>();
		for await (const page of readRows(db as unknown as Reader, t)) {
			pages.push(page.length);
			for (const r of page) ids.add(r.id);
		}
		expect(pages).toEqual([500, 500, 203]);
		expect(ids.size).toBe(1203);
	});
});

describe('round trip', () => {
	it('restores every app-owned table byte for byte', async () => {
		await seed(db);
		// A picture and a page body far past one SQL statement's size.
		db.raw
			.prepare(`UPDATE wiki_assets SET bytes = ?`)
			.run(Uint8Array.from({ length: 300_000 }, (_, i) => i % 256));
		db.raw.prepare(`UPDATE wiki_pages SET body = ? || slug`).run("a'🎬\n".repeat(40_000));
		const m = await runBackup(db, bucket, NOW);
		const tables = await readBack(bucket, m);
		const sql = restoreSql(tables, true);
		expect(Math.max(...sql.map((s) => new TextEncoder().encode(s).length))).toBeLessThan(100_000);

		const target = memoryD1();
		run(target.raw, sql);
		for (const t of tables) {
			expect(t.rows.length, t.name).toBeGreaterThan(0);
			expect(exact(target.raw, t.name), t.name).toEqual(exact(db.raw, t.name));
		}
		expect(target.raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);

		// Restoring again over itself is harmless, including parents others point at.
		run(target.raw, sql);
		expect(exact(target.raw, 'documents')).toEqual(exact(db.raw, 'documents'));
	});

	it('writes a manifest with counts, checksums and the files in the bucket', async () => {
		await bucket.put('media/a/800.jpg', 'x');
		await bucket.put('worship/b', 'yy');
		const m = await runBackup(db, bucket, NOW);
		expect(
			JSON.parse(await (await bucket.get('backups/2026-11-29/manifest.json'))!.text())
		).toEqual(m);
		expect(m.objects).toEqual([
			{ key: 'media/a/800.jpg', size: 1, etag: 'e-media/a/800.jpg' },
			{ key: 'worship/b', size: 2, etag: 'e-worship/b' }
		]);
		expect(m.tables.every((t) => t.files.every((f) => f.sha256.length === 64))).toBe(true);
		expect(m.goneSinceLast).toEqual([]);

		await bucket.delete('worship/b');
		const next = await runBackup(db, bucket, new Date('2026-11-30T14:30:00Z'));
		expect(next.goneSinceLast).toEqual(['worship/b']);
	});

	it('reports what differs, so only lost rows can be put back', () => {
		const backup = [
			{ id: 1, v: 'a' },
			{ id: 2, v: 'b' },
			{ id: 3, v: 'c' }
		];
		const current = [
			{ id: 1, v: 'a' },
			{ id: 2, v: 'B' },
			{ id: 4, v: 'd' }
		];
		expect(diffRows(backup, current, ['id', 'v'], ['id'])).toEqual({
			missing: [{ id: 3, v: 'c' }],
			changed: 1,
			extra: 1,
			same: 1
		});
	});
});

describe('keeping and pruning', () => {
	const day = (back: number) =>
		new Date(Date.parse('2026-11-29') - back * 86_400_000).toISOString().slice(0, 10);

	it('keeps 30 days, then one a week for six months', () => {
		const found = Array.from({ length: 220 }, (_, i) => ({ date: day(i), complete: true }));
		const dropped = new Set(prunePlan(found, '2026-11-29'));
		const kept = found.map((f) => f.date).filter((d) => !dropped.has(d));
		for (let i = 0; i <= 30; i++) expect(kept).toContain(day(i));
		const older = kept.filter((d) => d < day(30));
		// Sundays: the last day of each Monday week.
		expect(older.every((d) => new Date(d).getUTCDay() === 0)).toBe(true);
		expect(older.length).toBeGreaterThanOrEqual(21);
		expect(older.every((d) => d >= day(183))).toBe(true);
	});

	it('keeps the same weekly copy as the days age', () => {
		// 2026-10-05 is a Monday; run the pruning day by day as the job would.
		let found: string[] = [];
		for (let i = 0; i < 90; i++) {
			const today = new Date(Date.parse('2026-10-05') + i * 86_400_000).toISOString().slice(0, 10);
			found.push(today);
			const drop = new Set(
				prunePlan(
					found.map((date) => ({ date, complete: true })),
					today
				)
			);
			found = found.filter((d) => !drop.has(d));
		}
		expect(found).toContain('2026-10-11');
		expect(found).toContain('2026-10-18');
		expect(found).not.toContain('2026-10-12');
	});

	it('never keeps a broken folder over a good one, nor deletes the only good copy', () => {
		expect(
			prunePlan(
				[
					{ date: '2026-09-07', complete: true },
					{ date: '2026-09-09', complete: false }
				],
				'2026-11-29'
			)
		).toEqual(['2026-09-09']);
		expect(prunePlan([{ date: '2025-01-01', complete: true }], '2026-11-29')).toEqual([]);
	});

	it('deletes the old folders from the bucket in the same run', async () => {
		await bucket.put('backups/2026-01-01/manifest.json', '{"objects":[]}');
		await bucket.put('backups/2026-01-01/audit.ndjson', '');
		await bucket.put('media/keep/800.jpg', 'x');
		await runBackup(db, bucket, NOW);
		const keys = [...bucket.store.keys()];
		expect(keys.some((k) => k.startsWith('backups/2026-01-01/'))).toBe(false);
		expect(keys).toContain('media/keep/800.jpg');
	});
});

describe('the daily run', () => {
	it('waits for 03:00 church time, then runs once a day', async () => {
		expect(await maybeBackup(db, bucket, new Date('2026-11-29T07:00:00Z'))).toBe('early');
		expect(await maybeBackup(db, bucket, new Date('2026-11-29T08:10:00Z'))).toBe('written');
		expect(await maybeBackup(db, bucket, new Date('2026-11-29T20:00:00Z'))).toBe('done');
		expect(await maybeBackup(db, bucket, new Date('2026-11-30T08:10:00Z'))).toBe('written');
		expect(await backupStatus(db, new Date('2026-11-30T09:00:00Z'))).toEqual({
			state: 'ok',
			lastOk: '2026-11-30T08:10:00.000Z',
			gone: 0
		});
		expect((await backupStatus(db, new Date('2026-12-03T09:00:00Z'))).state).toBe('late');
	});

	it('records a failure without throwing, and tries again an hour later', async () => {
		expect((await backupStatus(db, NOW)).state).toBe('none');
		const broken = memoryBucket();
		broken.put = async () => {
			throw new Error('R2 is down');
		};
		expect(await maybeBackup(db, broken, NOW)).toBe('failed');
		expect((await backupStatus(db, NOW)).state).toBe('failed');
		expect(await maybeBackup(db, bucket, new Date(NOW.getTime() + 60_000))).toBe('waiting');
		expect(await maybeBackup(db, bucket, new Date(NOW.getTime() + RETRY_MS))).toBe('written');
		expect((await backupStatus(db, new Date(NOW.getTime() + RETRY_MS))).state).toBe('ok');
	});

	it('shows a run that died half way as failed', async () => {
		db.raw
			.prepare(`INSERT INTO audit (at, who, action) VALUES (?, 'backup', 'backup-start')`)
			.run(NOW.toISOString());
		expect((await backupStatus(db, NOW)).state).toBe('none');
		const later = new Date(NOW.getTime() + STUCK_MS + 1000);
		expect((await backupStatus(db, later)).state).toBe('failed');
	});

	it('never throws, even with no database', async () => {
		const dead = {
			prepare: () => {
				throw new Error('no database');
			}
		} as unknown as D1Database;
		expect(await maybeBackup(dead, bucket, NOW)).toBe('failed');
	});
});

describe('the code', () => {
	it('is only reachable from the verified pull', () => {
		const walk = (dir: string): string[] =>
			readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
				e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]
			);
		const callers = walk('src/routes').filter((f) =>
			/maybeBackup\(|runBackup\(/.test(readFileSync(f, 'utf8'))
		);
		expect(callers).toEqual(['src/routes/api/pull/+server.ts']);
	});
});
