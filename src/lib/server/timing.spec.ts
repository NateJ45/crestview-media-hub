import { describe, expect, it } from 'vitest';
import {
	instrumentD1,
	isPlainRead,
	oncePerRequest,
	serverTiming,
	timingFor,
	withTiming
} from './timing';

// A stand-in for the D1 binding with the runtime's shape: methods on prototypes, `bind`
// returning another statement, and `first` calling `all` on the same statement. Rows live in
// a shared table so a write is visible to the next read.
const table: { n: number }[] = [{ n: 1 }];
let trips = 0;
class Stmt {
	constructor(readonly sql: string) {}
	bind(..._values: unknown[]) {
		return new Stmt(this.sql);
	}
	async all<T = { n: number }>() {
		trips++;
		return { results: table.map((r) => ({ ...r })) as T[] };
	}
	async first() {
		return (await this.all()).results[0] ?? null;
	}
	async run() {
		trips++;
		table.push({ n: table.length + 1 });
		return {};
	}
	async raw() {
		trips++;
		return table.map((r) => [r.n]);
	}
}
class Db {
	prepare(sql: string) {
		return new Stmt(sql);
	}
	async batch(s: Stmt[]) {
		trips++;
		return s.map(() => ({}));
	}
}

const db = new Db();
instrumentD1(db);
instrumentD1(db); // twice is harmless

describe('request timing', () => {
	it('counts each round trip once, first included', async () => {
		const t = await withTiming(async (t) => {
			await db.prepare('SELECT 1').bind(1).first();
			await db.prepare('SELECT 2').all();
			await db.batch([db.prepare('SELECT 3'), db.prepare('SELECT 4')]);
			return t;
		});
		expect(t.queries).toBe(3);
	});

	it('keeps concurrent requests apart', async () => {
		const [a, b] = await Promise.all([
			withTiming(async (t) => {
				await Promise.all([db.prepare('SELECT a').all(), db.prepare('UPDATE x SET y = 1').run()]);
				return t;
			}),
			withTiming(async (t) => {
				await db.prepare('SELECT b').raw();
				return t;
			})
		]);
		expect([a.queries, b.queries]).toEqual([2, 1]);
	});

	it('counts nothing outside a request', async () => {
		await db.prepare('SELECT 1').all();
		const t = await withTiming(async (t) => t);
		expect(t.queries).toBe(0);
	});

	it('writes counts and times only', () => {
		expect(
			serverTiming(
				{
					start: 1000,
					queries: 4,
					dbMs: 12.4,
					dbWait: 7.6,
					open: 0,
					openedAt: 0,
					shared: 2,
					cached: 0,
					batched: 0,
					reads: new Map(),
					once: new Map()
				},
				1050
			)
		).toBe('db;dur=8;desc="4 queries, 2 shared, 0 cached, 12ms summed", total;dur=50');
	});

	it('counts calls still running when the header is written', () => {
		const t = {
			start: 1000,
			queries: 1,
			dbMs: 0,
			dbWait: 0,
			open: 1,
			openedAt: performance.now() - 40,
			shared: 0,
			cached: 0,
			batched: 0,
			reads: new Map(),
			once: new Map()
		};
		const dur = Number(/db;dur=(\d+)/.exec(serverTiming(t, 1050))![1]);
		expect(dur).toBeGreaterThanOrEqual(40);
	});

	it('waits once for calls that overlap', async () => {
		const slow = (ms: number) => new Promise((r) => setTimeout(r, ms));
		const t = await withTiming(async (t) => {
			await Promise.all([
				db.prepare('SELECT p1').all(),
				db.prepare('SELECT p2').all(),
				db.prepare('SELECT p3').all()
			]);
			await slow(30); // not D1: not waiting
			return t;
		});
		expect(t.queries).toBe(3);
		expect(t.dbWait).toBeLessThanOrEqual(t.dbMs + 0.5);
		expect(t.dbWait).toBeLessThan(25);
		expect(t.open).toBe(0);
	});

	it('simulated latency adds a pause per call, only when set', async () => {
		const { simulateD1Latency } = await import('./timing');
		simulateD1Latency(20);
		try {
			const t = await withTiming(async (t) => {
				await db.prepare('SELECT s1').all();
				await db.prepare('SELECT s2').all();
				return t;
			});
			expect(t.dbWait).toBeGreaterThanOrEqual(38);
		} finally {
			simulateD1Latency(0);
		}
		const t = await withTiming(async (t) => {
			await db.prepare('SELECT s3').all();
			return t;
		});
		expect(t.dbWait).toBeLessThan(15);
	});
});

describe('who gets the Server-Timing header', () => {
	const t = {
		start: 1000,
		queries: 4,
		dbMs: 12,
		dbWait: 7,
		open: 0,
		openedAt: 0,
		shared: 0,
		cached: 0,
		batched: 0,
		reads: new Map(),
		once: new Map()
	};
	it('nobody signed out: query counts on the sign-in pages would hint who is on the Roster', () => {
		expect(timingFor(t, false, 1050)).toBeNull();
	});
	it('signed-in people still get it', () => {
		expect(timingFor(t, true, 1050)).toBe(serverTiming(t, 1050));
	});
});

describe('per-request read cache', () => {
	it('shares an identical read, by SQL and bound values', async () => {
		const before = trips;
		const t = await withTiming(async (t) => {
			const q = () => db.prepare('SELECT * FROM t WHERE k = ?').bind('a').all();
			await Promise.all([q(), q()]);
			await q();
			await db.prepare('SELECT * FROM t WHERE k = ?').bind('b').all();
			return t;
		});
		expect(trips - before).toBe(2);
		expect(t.shared).toBe(2);
	});

	it('gives every caller its own copy', async () => {
		await withTiming(async () => {
			const q = () => db.prepare('SELECT n FROM t').all<{ n: number }>();
			const a = await q();
			a.results[0].n = 99;
			const b = await q();
			expect(b.results[0].n).not.toBe(99);
		});
	});

	it('reads again after any write', async () => {
		await withTiming(async () => {
			const count = async () => (await db.prepare('SELECT n FROM t').all()).results.length;
			const first = await count();
			await db.prepare('INSERT INTO t (n) VALUES (?)').bind(1).run();
			expect(await count()).toBe(first + 1);
			await db.batch([db.prepare('DELETE FROM t')]);
			const before = trips;
			await count();
			expect(trips - before).toBe(1);
		});
	});

	it('never shares across requests', async () => {
		const before = trips;
		await withTiming(() => db.prepare('SELECT once').all());
		await withTiming(() => db.prepare('SELECT once').all());
		expect(trips - before).toBe(2);
	});

	it('only caches plain reads', () => {
		expect(isPlainRead('  select * from t')).toBe(true);
		expect(isPlainRead('WITH x AS (SELECT 1) SELECT * FROM x')).toBe(true);
		expect(isPlainRead('UPDATE t SET a = 1')).toBe(false);
		expect(isPlainRead('INSERT INTO t VALUES (1) RETURNING id')).toBe(false);
		expect(isPlainRead('DELETE FROM t RETURNING *')).toBe(false);
		expect(isPlainRead('PRAGMA table_info(t)')).toBe(false);
		expect(isPlainRead('SELECT 1; DELETE FROM t')).toBe(false);
	});
});

describe('oncePerRequest', () => {
	it('runs a sweep once per request, and again in the next', async () => {
		let runs = 0;
		const sweep = () => oncePerRequest('sweep', async () => void runs++);
		await withTiming(async () => {
			await Promise.all([sweep(), sweep()]);
			await sweep();
		});
		await withTiming(() => sweep());
		expect(runs).toBe(2);
	});
});
