// Test-only D1 stand-in over node:sqlite, so db.ts runs against the real migration SQL
// without a Workers runtime. Covers the D1 surface db.ts uses: prepare/bind/all/first/run/batch.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

class Stmt {
	constructor(
		private db: DatabaseSync,
		public sql: string,
		private params: SQLInputValue[] = []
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
