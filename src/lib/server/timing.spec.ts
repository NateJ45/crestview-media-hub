import { describe, expect, it } from 'vitest';
import { instrumentD1, serverTiming, withTiming } from './timing';

// A stand-in for the D1 binding with the runtime's shape: methods on prototypes, `bind`
// returning another statement, and `first` calling `all` on the same statement.
class Stmt {
	bind() {
		return new Stmt();
	}
	async all() {
		return { results: [] };
	}
	async first() {
		await this.all();
		return null;
	}
	async run() {
		return {};
	}
	async raw() {
		return [];
	}
}
class Db {
	prepare() {
		return new Stmt();
	}
	async batch(s: Stmt[]) {
		return s.map(() => ({}));
	}
}

describe('request timing', () => {
	const db = new Db();
	instrumentD1(db);
	instrumentD1(db); // twice is harmless

	it('counts each statement run once, first included', async () => {
		const t = await withTiming(async (t) => {
			await db.prepare().bind().first();
			await db.prepare().all();
			await db.batch([db.prepare(), db.prepare()]);
			return t;
		});
		expect(t.queries).toBe(3);
	});

	it('keeps concurrent requests apart', async () => {
		const [a, b] = await Promise.all([
			withTiming(async (t) => {
				await Promise.all([db.prepare().all(), db.prepare().run()]);
				return t;
			}),
			withTiming(async (t) => {
				await db.prepare().raw();
				return t;
			})
		]);
		expect([a.queries, b.queries]).toEqual([2, 1]);
	});

	it('counts nothing outside a request', async () => {
		await db.prepare().all();
		const t = await withTiming(async (t) => t);
		expect(t.queries).toBe(0);
	});

	it('writes counts and times only', () => {
		expect(serverTiming({ start: 1000, queries: 4, dbMs: 12.4 }, 1050)).toBe(
			'db;dur=12;desc="4 queries", total;dur=50'
		);
	});
});
