// The backup's shape, shared by the Worker job (src/lib/server/backup.ts) and the restore
// script (scripts/restore-backup.mjs, which Node runs straight from this file). Keep it free
// of imports and of TypeScript that cannot be type-stripped (no enums, no parameter
// properties). docs/BACKUPS.md.

/**
 * The rota mirror: `upsertSnapshot` (db.ts) empties and refills exactly these. They ARE backed
 * up (2026-12-09): with the Sheet retired the mirror is the pull's own base (sync.ts
 * `pullBase`), so nothing else could rebuild it. A new mirror table goes here.
 */
export const MIRROR_TABLES = [
	'people',
	'services',
	'away',
	'draft',
	'training',
	'checklists',
	'logs',
	'meta'
] as const;

/**
 * Short-lived sign-in state, left out on purpose: live session tokens and one-time codes
 * should not sit in a file for months, and nothing is lost (people sign in again).
 * Accounts and passkeys (`user`, `account`, `passkey`) ARE backed up.
 */
export const EPHEMERAL_TABLES = [
	'session',
	'verification',
	'rateLimit',
	'signin_limits',
	// The NIV daily verse cache: API.Bible allows no copy older than 30 days (bible-api.ts).
	'verse_cache',
	// The Subsplash sermons and live times on /watch: Subsplash holds the originals (subsplash.ts).
	'subsplash_items',
	'subsplash_state'
] as const;

/**
 * Built from other tables and rebuilt on demand (the search index, docs/SEARCH.md), so not
 * backed up. The full-text table and its shadow tables are skipped as a virtual table.
 */
export const DERIVED_TABLES = [
	'search_units',
	'search_vocab',
	'search_changes',
	'search_built',
	'search_vectors',
	// Stamps for the shared read cache (timing.ts): a restored old number could match a Worker's copy.
	'data_version'
] as const;

export const BACKUP_PREFIX = 'backups/';
export const MANIFEST = 'manifest.json';
export const FORMAT = 1;
/** Every day is kept this long, then one a week. */
export const DAILY_DAYS = 30;
export const WEEKLY_DAYS = 183;
/** A table's NDJSON is split into more than one object past about this many characters. */
const PART_CHARS = 4 * 1024 * 1024;
const PAGE_ROWS = 500;
const PAGE_BLOB_ROWS = 5;
/** Longest piece of one value in one SQL statement (D1 refuses statements over 100 KB). */
const CHUNK = 10_000;
const BIG_ROW = 60_000;

export type Value = string | number | null | { $blob: string };
export type Row = Record<string, Value>;

export interface TableInfo {
	name: string;
	columns: string[];
	/** Primary key columns in key order; empty when the table has none. */
	pk: string[];
	/** Tables this one has foreign keys to. */
	parents: string[];
	hasBlob: boolean;
	blobColumns: string[];
	withoutRowid: boolean;
}

export interface FileEntry {
	key: string;
	rows: number;
	bytes: number;
	sha256: string;
}

export interface TableEntry {
	name: string;
	rows: number;
	columns: string[];
	pk: string[];
	parents: string[];
	files: FileEntry[];
}

export interface ObjectEntry {
	key: string;
	size: number;
	etag: string;
}

export interface Manifest {
	format: number;
	date: string;
	startedAt: string;
	finishedAt: string;
	/** The newest applied migration (d1_migrations), or null if that table is absent. */
	lastMigration: string | null;
	/** `mirror` is empty since 2026-12-09 (the mirror is backed up); kept for older manifests. */
	excluded: { mirror: string[]; ephemeral: string[] };
	tables: TableEntry[];
	/** Every R2 object outside backups/ on the day: listed, not copied. */
	objects: ObjectEntry[];
	/** Keys listed by the previous backup that are gone now. */
	goneSinceLast: string[];
}

/** The part of D1 the export needs. */
export interface Reader {
	prepare(sql: string): {
		all<T>(): Promise<{ results: T[] }>;
		bind(...values: unknown[]): { all<T>(): Promise<{ results: T[] }> };
	};
}

export const quoteName = (name: string) => `"${name.replaceAll('"', '""')}"`;

async function rowsOf<T>(db: Reader, sql: string, ...values: unknown[]): Promise<T[]> {
	const stmt = db.prepare(sql);
	return (await (values.length ? stmt.bind(...values) : stmt).all<T>()).results;
}

/**
 * Every table that has to be backed up, found from the database itself. `only` skips the
 * column queries for other tables (each is a slow call from the restore script).
 */
export async function discoverTables(db: Reader, only?: Set<string>): Promise<TableInfo[]> {
	const all = await rowsOf<{ name: string; sql: string | null }>(
		db,
		`SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name`
	);
	const skip = new Set<string>([...EPHEMERAL_TABLES, ...DERIVED_TABLES, 'd1_migrations']);
	const virtual = all.filter((t) => /^\s*CREATE\s+VIRTUAL/i.test(t.sql ?? '')).map((t) => t.name);
	const out: TableInfo[] = [];
	for (const { name, sql } of all) {
		if (skip.has(name) || name.startsWith('sqlite_') || name.startsWith('_cf_')) continue;
		if (only && !only.has(name)) continue;
		// A search index and its shadow tables are built from other tables.
		if (virtual.some((v) => name === v || name.startsWith(`${v}_`))) continue;
		const cols = await rowsOf<{ name: string; type: string; pk: number }>(
			db,
			`PRAGMA table_info(${quoteName(name)})`
		);
		const fks = await rowsOf<{ table: string }>(db, `PRAGMA foreign_key_list(${quoteName(name)})`);
		out.push({
			name,
			columns: cols.map((c) => c.name),
			pk: cols
				.filter((c) => c.pk > 0)
				.sort((a, b) => a.pk - b.pk)
				.map((c) => c.name),
			parents: [...new Set(fks.map((f) => f.table))].filter((p) => p !== name),
			hasBlob: cols.some((c) => /blob/i.test(c.type)),
			blobColumns: cols.filter((c) => /blob/i.test(c.type)).map((c) => c.name),
			withoutRowid: /WITHOUT\s+ROWID/i.test(sql ?? '')
		});
	}
	return out;
}

function toBase64(bytes: Uint8Array): string {
	let s = '';
	for (let i = 0; i < bytes.length; i += 0x8000) {
		s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	}
	return btoa(s);
}

const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** A column value as it goes into JSON. D1 hands a BLOB back as an array of numbers. */
export function encodeValue(v: unknown): Value {
	if (v === null || v === undefined) return null;
	if (typeof v === 'string' || typeof v === 'number') return v;
	if (v instanceof ArrayBuffer) return { $blob: toBase64(new Uint8Array(v)) };
	if (ArrayBuffer.isView(v)) {
		return { $blob: toBase64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
	}
	if (Array.isArray(v)) return { $blob: toBase64(Uint8Array.from(v as number[])) };
	throw new Error(`cannot back up a value of type ${typeof v}`);
}

/** A table's rows, a page at a time, so one large table never has to fit in one query. */
export async function* readRows(db: Reader, t: TableInfo): AsyncGenerator<Row[]> {
	const size = t.hasBlob ? PAGE_BLOB_ROWS : PAGE_ROWS;
	const cols = t.columns.map(quoteName).join(', ');
	const from = quoteName(t.name);
	let after: number | null = null;
	let offset = 0;
	for (;;) {
		let found: Record<string, unknown>[];
		if (t.withoutRowid) {
			const order = t.pk.map(quoteName).join(', ');
			found = await rowsOf(
				db,
				`SELECT ${cols} FROM ${from} ORDER BY ${order} LIMIT ${size} OFFSET ${offset}`
			);
		} else if (after === null) {
			found = await rowsOf(
				db,
				`SELECT rowid AS "__at", ${cols} FROM ${from} ORDER BY rowid LIMIT ${size}`
			);
		} else {
			found = await rowsOf(
				db,
				`SELECT rowid AS "__at", ${cols} FROM ${from} WHERE rowid > ?1 ORDER BY rowid LIMIT ${size}`,
				after
			);
		}
		if (!found.length) return;
		offset += found.length;
		if (!t.withoutRowid) after = Number(found[found.length - 1].__at);
		yield found.map((r) => Object.fromEntries(t.columns.map((c) => [c, encodeValue(r[c])])));
		if (found.length < size) return;
	}
}

/** A table as NDJSON, in parts of a bounded size. An empty table is one empty part. */
export async function* ndjsonParts(
	db: Reader,
	t: TableInfo
): AsyncGenerator<{ text: string; rows: number }> {
	let lines: string[] = [];
	let chars = 0;
	let sent = false;
	for await (const page of readRows(db, t)) {
		for (const row of page) {
			const line = JSON.stringify(row) + '\n';
			lines.push(line);
			chars += line.length;
			if (chars >= PART_CHARS) {
				yield { text: lines.join(''), rows: lines.length };
				sent = true;
				lines = [];
				chars = 0;
			}
		}
	}
	if (lines.length || !sent) yield { text: lines.join(''), rows: lines.length };
}

export const parseNdjson = (text: string): Row[] =>
	text
		.split('\n')
		.filter(Boolean)
		.map((l) => JSON.parse(l) as Row);

export async function sha256(data: string | Uint8Array): Promise<string> {
	const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
	const hash = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
	return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
/** The Monday of a date's week: what "one a week" groups by. */
function weekOf(date: string): string {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
	return d.toISOString().slice(0, 10);
}

/**
 * Which dated backups to delete. Kept: everything from the last 30 days, then the last
 * complete one of each week back to about six months, and always the newest complete one.
 */
export function prunePlan(found: { date: string; complete: boolean }[], today: string): string[] {
	const sorted = [...found].sort((a, b) => b.date.localeCompare(a.date));
	const keep = new Set<string>();
	const weeks = new Set<string>();
	const newest = sorted.find((b) => b.complete);
	if (newest) keep.add(newest.date);
	for (const b of sorted) {
		const age = daysBetween(b.date, today);
		if (age <= DAILY_DAYS) keep.add(b.date);
		// Newest first, so the first complete one seen in a week is that week's last.
		if (!b.complete) continue;
		const week = weekOf(b.date);
		if (!weeks.has(week) && age <= WEEKLY_DAYS) keep.add(b.date);
		weeks.add(week);
	}
	return sorted.map((b) => b.date).filter((d) => !keep.has(d));
}

function hexOf(bytes: Uint8Array): string {
	let s = '';
	for (const b of bytes) s += b.toString(16).padStart(2, '0');
	return s;
}

// As bytes when the text has a NUL (SQL cannot spell it) or says BEGIN TRANSACTION: wrangler
// then cuts that and "COMMIT;" out of a SQL file, even from inside quotes.
const textSql = (s: string) =>
	s.includes('\0') || s.includes('BEGIN TRANSACTION')
		? `CAST(X'${hexOf(new TextEncoder().encode(s))}' AS TEXT)`
		: `'${s.replaceAll("'", "''")}'`;

function literal(v: Value): string {
	if (v === null) return 'NULL';
	if (typeof v === 'number') return String(v);
	if (typeof v === 'string') return textSql(v);
	return `X'${hexOf(fromBase64(v.$blob))}'`;
}

/** The statements that put one row back. A large value goes in empty and is then appended to. */
export function insertSql(table: string, pk: string[], columns: string[], row: Row): string[] {
	const values = columns.map((c) => literal(row[c] ?? null));
	const long: string[] = [];
	if (values.reduce((n, v) => n + v.length, 0) > BIG_ROW) {
		columns.forEach((c, i) => {
			if (values[i].length > 2000 && !pk.includes(c)) {
				long.push(c);
				values[i] = typeof row[c] === 'string' ? `''` : `X''`;
			}
		});
	}
	const out = [
		`INSERT INTO ${quoteName(table)} (${columns.map(quoteName).join(', ')}) VALUES (${values.join(', ')});`
	];
	if (!long.length) return out;
	if (!pk.length) throw new Error(`${table} has a very large row and no primary key to find it by`);
	const where = pk.map((c) => `${quoteName(c)} = ${literal(row[c] ?? null)}`).join(' AND ');
	for (const c of long) {
		const v = row[c] as string | { $blob: string };
		const col = quoteName(c);
		const pieces: string[] = [];
		if (typeof v === 'string') {
			for (let at = 0; at < v.length;) {
				let end = Math.min(at + CHUNK, v.length);
				// Never split a surrogate pair between two statements.
				const last = v.charCodeAt(end - 1);
				if (end < v.length && last >= 0xd800 && last <= 0xdbff) end--;
				pieces.push(`${col} || ${textSql(v.slice(at, end))}`);
				at = end;
			}
		} else {
			const bytes = fromBase64(v.$blob);
			for (let at = 0; at < bytes.length; at += CHUNK) {
				pieces.push(`CAST(${col} || X'${hexOf(bytes.subarray(at, at + CHUNK))}' AS BLOB)`);
			}
		}
		for (const piece of pieces) {
			out.push(`UPDATE ${quoteName(table)} SET ${col} = ${piece} WHERE ${where};`);
		}
	}
	return out;
}

export interface TableRestore {
	name: string;
	pk: string[];
	columns: string[];
	parents: string[];
	rows: Row[];
	/** Never empty the table first: these rows are only part of it, and replace their own keys. */
	keep?: boolean;
}

/**
 * `assignments` rows from a backup made before 0241 hold no first Photo or Video: those were in
 * `creative_slots`. Gives the rows to put back, with each one added. A later backup has them already
 * and comes back as it is.
 */
export function withCreativeSeats(seats: Row[], creative: Row[]): Row[] {
	if (seats.some((r) => r.slot === 'photo' || r.slot === 'video')) return seats;
	return [
		...seats,
		...creative.map((r) => ({
			service_id: r.service_id,
			slot: r.slot,
			person: r.person,
			version: 1,
			changed_at: r.updated_at,
			changed_by: r.updated_by
		}))
	];
}

/** The six job columns `av_sundays` had until migration 0225, and the seat each one was. */
export const OLD_JOB_COLUMNS: Record<string, string> = {
	trad_stream: 'tradStream',
	trad_sound: 'tradSound',
	trad_pro: 'tradPro',
	trad_camera: 'tradCamera',
	cont_sound: 'contSound',
	cont_pro: 'contPro'
};

/**
 * `av_sundays` rows from a backup made before 0225: the days without the job columns, and the
 * `assignments` rows those columns stood for (for a backup made before 0222, which has no other).
 */
export function readOldSundays(rows: Row[]): { days: Row[]; seats: Row[] } {
	const days: Row[] = [];
	const seats: Row[] = [];
	for (const row of rows) {
		const day: Row = {};
		for (const [col, value] of Object.entries(row)) {
			const slot = OLD_JOB_COLUMNS[col];
			if (!slot) day[col] = value;
			else
				seats.push({
					service_id: row.service_id,
					slot,
					person: value,
					version: 1,
					changed_at: row.changed_at,
					changed_by: row.changed_by
				});
		}
		days.push(day);
	}
	return { days, seats };
}

/** Parents the schema does not declare as foreign keys. (`creative_slots` first: a trigger of 0241
 *  copies each of its rows to `assignments`, whose own row then replaces the copy.) */
const ALSO_PARENTS: Record<string, string[]> = {
	assignments: ['av_sundays', 'creative_slots']
};

/** Parents before the tables that point at them. */
export function insertOrder<T extends { name: string; parents: string[] }>(tables: T[]): T[] {
	const byName = new Map(tables.map((t) => [t.name, t]));
	const done = new Set<string>();
	const out: T[] = [];
	const visit = (t: T) => {
		if (done.has(t.name)) return;
		done.add(t.name);
		for (const p of [...t.parents, ...(ALSO_PARENTS[t.name] ?? [])]) {
			const parent = byName.get(p);
			if (parent) visit(parent);
		}
		out.push(t);
	};
	tables.forEach(visit);
	return out;
}

/**
 * The SQL for a restore. `replace` empties each chosen table first; without it only the
 * rows given are inserted (the caller passes just the missing ones). Foreign keys are
 * checked at the end, so order within the transaction cannot trip them.
 */
export function restoreSql(tables: TableRestore[], replace: boolean): string[] {
	const ordered = insertOrder(tables);
	const out = ['PRAGMA defer_foreign_keys = true;'];
	if (replace) {
		for (const t of [...ordered].reverse())
			if (!t.keep) out.push(`DELETE FROM ${quoteName(t.name)};`);
	}
	for (const t of ordered) {
		for (const row of t.rows) out.push(...insertSql(t.name, t.pk, t.columns, row));
	}
	return out;
}

export interface Diff {
	/** In the backup, not in the database. */
	missing: Row[];
	/** In both under the same key but different. */
	changed: number;
	/** In the database, not in the backup (made since, or never backed up). */
	extra: number;
	same: number;
}

/** Compare a table's rows by primary key (by the whole row when there is none). */
export function diffRows(backup: Row[], current: Row[], columns: string[], pk: string[]): Diff {
	const key = (r: Row) => JSON.stringify((pk.length ? pk : columns).map((c) => r[c] ?? null));
	const whole = (r: Row) => JSON.stringify(columns.map((c) => r[c] ?? null));
	const now = new Map<string, string[]>();
	for (const r of current) now.set(key(r), [...(now.get(key(r)) ?? []), whole(r)]);
	const out: Diff = { missing: [], changed: 0, extra: 0, same: 0 };
	for (const r of backup) {
		const matches = now.get(key(r));
		const was = matches?.shift();
		if (was === undefined) out.missing.push(r);
		else if (was === whole(r)) out.same++;
		else out.changed++;
	}
	for (const left of now.values()) out.extra += left.length;
	return out;
}
