// Test-only D1 stand-in over node:sqlite, so db.ts runs against the real migration SQL
// without a Workers runtime. Covers the D1 surface db.ts uses: prepare/bind/all/first/run/batch.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

class Stmt {
	constructor(
		protected db: DatabaseSync,
		public sql: string,
		protected params: SQLInputValue[] = []
	) {}
	bind(...values: unknown[]) {
		return new Stmt(
			this.db,
			this.sql,
			values.map((v) => (typeof v === 'boolean' ? Number(v) : (v as SQLInputValue)))
		);
	}
	// D1 numbers ?1, ?2 the same way sqlite does, so positional params pass straight through.
	all<T>() {
		return Promise.resolve({
			results: this.db.prepare(this.sql).all(...this.params) as T[],
			success: true
		});
	}
	first<T>() {
		return Promise.resolve((this.db.prepare(this.sql).get(...this.params) as T) ?? null);
	}
	run() {
		const r = this.db.prepare(this.sql).run(...this.params);
		return Promise.resolve({
			success: true,
			results: [],
			meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) }
		});
	}
	rawAll() {
		const isRead = /^\s*select/i.test(this.sql);
		if (isRead) return { results: this.db.prepare(this.sql).all(...this.params), success: true };
		const r = this.db.prepare(this.sql).run(...this.params);
		return {
			results: [],
			success: true,
			meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) }
		};
	}
}

export function memoryD1(): D1Database & { raw: DatabaseSync; statementsRun: number } {
	const raw = new DatabaseSync(':memory:');
	const dir = join(process.cwd(), 'migrations');
	for (const f of readdirSync(dir).sort()) raw.exec(readFileSync(join(dir, f), 'utf8'));
	const api = {
		raw,
		statementsRun: 0,
		prepare: (sql: string) => new Stmt(raw, sql),
		batch: async (stmts: Stmt[]) => {
			raw.exec('BEGIN');
			try {
				const out = stmts.map((s) => s.rawAll());
				raw.exec('COMMIT');
				api.statementsRun += stmts.length;
				return out;
			} catch (e) {
				raw.exec('ROLLBACK');
				throw e;
			}
		}
	};
	return api as unknown as D1Database & { raw: DatabaseSync; statementsRun: number };
}

/** Where each statement ran, for the read replication tests: the binding itself or a session. */
export type Trip = { on: 'primary' | 'session'; sql: string };

async function runBatch(raw: DatabaseSync, stmts: Stmt[]) {
	raw.exec('BEGIN');
	try {
		const out = stmts.map((s) => s.rawAll());
		raw.exec('COMMIT');
		return out;
	} catch (e) {
		raw.exec('ROLLBACK');
		throw e;
	}
}

/** A statement that notes, in `trips`, where it ran. */
class TrackedStmt extends Stmt {
	constructor(
		db: DatabaseSync,
		sql: string,
		private on: Trip['on'],
		private trips: Trip[],
		params: SQLInputValue[] = []
	) {
		super(db, sql, params);
	}
	bind(...values: unknown[]) {
		const b = super.bind(...values) as TrackedStmt;
		return new TrackedStmt(this.db, this.sql, this.on, this.trips, b.params);
	}
	all<T>() {
		this.trips.push({ on: this.on, sql: this.sql });
		return super.all<T>();
	}
	first<T>() {
		this.trips.push({ on: this.on, sql: this.sql });
		return super.first<T>();
	}
	run() {
		this.trips.push({ on: this.on, sql: this.sql });
		return super.run();
	}
}

/** A D1 session (`withSession`): its own class, as in the runtime, over the same rows. */
class MemorySession {
	constructor(
		private raw: DatabaseSync,
		private trips: Trip[],
		private clock: { writes: number },
		readonly constraint: string
	) {}
	prepare(sql: string) {
		return new TrackedStmt(this.raw, sql, 'session', this.trips);
	}
	async batch(stmts: TrackedStmt[]) {
		for (const s of stmts) this.trips.push({ on: 'session', sql: s.sql });
		const out = await runBatch(this.raw, stmts);
		if (stmts.some((s) => !/^\s*select/i.test(s.sql))) this.clock.writes++;
		return out;
	}
	/** Lexicographically sortable, like D1's, and it moves on after a write. */
	getBookmark() {
		return `0000000${this.clock.writes}-00000001-00004f7d-feed`;
	}
}

/**
 * A D1 binding with the runtime's shape (methods on a prototype, so timing.ts can wrap it) and
 * `withSession`, over the real migrations. `trips` says where every statement ran.
 */
export function memoryD1Sessions() {
	const raw = new DatabaseSync(':memory:');
	const dir = join(process.cwd(), 'migrations');
	for (const f of readdirSync(dir).sort()) raw.exec(readFileSync(join(dir, f), 'utf8'));
	const trips: Trip[] = [];
	const clock = { writes: 0 };
	const sessions: MemorySession[] = [];
	class MemoryD1 {
		raw = raw;
		trips = trips;
		sessions = sessions;
		prepare(sql: string) {
			return new TrackedStmt(raw, sql, 'primary', trips);
		}
		async batch(stmts: TrackedStmt[]) {
			for (const s of stmts) trips.push({ on: 'primary', sql: s.sql });
			return runBatch(raw, stmts);
		}
		withSession(constraint = 'first-unconstrained') {
			const s = new MemorySession(raw, trips, clock, constraint);
			sessions.push(s);
			return s;
		}
	}
	return new MemoryD1();
}
