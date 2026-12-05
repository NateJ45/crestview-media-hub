import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	instrumentD1,
	setBatching,
	setSharedCache,
	shapeOf,
	withTiming,
	type RequestTiming
} from './timing';

// Reads started together go to D1 as one batch (docs/PERFORMANCE.md "One round trip for reads
// started together"). A binding that counts its batch calls, over the real migrations.
class Binding {
	batches: number[] = [];
	failNext = false;
	constructor(private inner: ReturnType<typeof memoryD1>) {}
	prepare(sql: string) {
		return this.inner.prepare(sql);
	}
	batch(s: D1PreparedStatement[]) {
		this.batches.push(s.length);
		if (this.failNext) {
			this.failNext = false;
			return Promise.reject(new Error('batch refused'));
		}
		return this.inner.batch(s);
	}
}

function setup() {
	const inner = memoryD1();
	const db = new Binding(inner);
	instrumentD1(db);
	return { db, d1: db as unknown as D1Database };
}

async function req<T>(fn: () => Promise<T>): Promise<{ out: T; t: RequestTiming }> {
	return withTiming(async (t) => ({ out: await fn(), t }));
}

beforeEach(() => {
	setBatching(true);
	setSharedCache(false);
});
afterEach(() => {
	setBatching(false);
	setSharedCache(true);
});

describe('reads started together share one round trip', () => {
	it('sends a fan-out of reads as one batch, each caller getting its own answer', async () => {
		const { db, d1 } = setup();
		await d1.prepare(`CREATE TABLE kv (key TEXT, value TEXT)`).run();
		await d1.prepare(`INSERT INTO kv (key, value) VALUES ('a', '1'), ('b', '2')`).run();
		const { out, t } = await req(() =>
			Promise.all([
				d1.prepare(`SELECT value FROM kv WHERE key = ?`).bind('a').first<{ value: string }>(),
				d1.prepare(`SELECT value FROM kv WHERE key = ?`).bind('b').first('value'),
				d1.prepare(`SELECT key FROM kv ORDER BY key`).all<{ key: string }>(),
				d1.prepare(`SELECT value FROM kv WHERE key = 'none'`).first()
			])
		);
		expect(out[0]).toEqual({ value: '1' });
		expect(out[1]).toBe('2');
		expect(out[2].results.map((r) => r.key)).toEqual(['a', 'b']);
		expect(out[3]).toBe(null);
		expect(db.batches).toEqual([4]);
		expect(t.queries).toBe(1);
		expect(t.batched).toBe(4);
	});

	it('a read on its own runs as before, with no batch', async () => {
		const { db, d1 } = setup();
		await req(() => d1.prepare(`SELECT 1 AS one`).first());
		expect(db.batches).toEqual([]);
	});

	it('outside a request nothing is batched', async () => {
		const { db, d1 } = setup();
		await Promise.all([d1.prepare(`SELECT 1 AS a`).first(), d1.prepare(`SELECT 2 AS b`).first()]);
		expect(db.batches).toEqual([]);
	});

	it('a failed batch runs each read on its own, so only the broken one fails', async () => {
		const { db, d1 } = setup();
		db.failNext = true;
		const { out } = await req(() =>
			Promise.allSettled([
				d1.prepare(`SELECT 1 AS a`).first(),
				d1.prepare(`SELECT * FROM no_such_table`).all()
			])
		);
		expect(out[0]).toEqual({ status: 'fulfilled', value: { a: 1 } });
		expect(out[1].status).toBe('rejected');
	});

	it('a write started beside waiting reads goes after them, as one by one', async () => {
		const { db, d1 } = setup();
		await d1.prepare(`CREATE TABLE kv (key TEXT, value TEXT)`).run();
		await d1.prepare(`INSERT INTO kv (key, value) VALUES ('k', 'old')`).run();
		const { out } = await req(() => {
			const r1 = d1.prepare(`SELECT value FROM kv WHERE key = 'k'`).first('value');
			const r2 = d1.prepare(`SELECT count(*) AS n FROM kv`).first('n');
			const w = d1.prepare(`UPDATE kv SET value = 'new' WHERE key = 'k'`).run();
			return Promise.all([r1, r2, w]);
		});
		expect(out[0]).toBe('old');
		expect(db.batches).toEqual([2]);
	});

	it('first(column) on a missing column still fails', async () => {
		expect(() => shapeOf({ name: 'first', args: ['nope'] }, { results: [{ a: 1 }] })).toThrow(
			/D1_COLUMN_NOTFOUND/
		);
		expect(shapeOf({ name: 'first', args: [] }, { results: [] })).toBe(null);
	});
});
