import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	instrumentD1,
	MAX_TOTAL_CHARS,
	sharedCacheSize,
	sharedReadTables,
	withTiming,
	writtenSharedTables,
	type RequestTiming
} from './timing';

// Two Workers over one database: each has its own memory (the cache is kept per binding object)
// and its own timing store per request, as two isolates would.
class Binding {
	constructor(private inner: ReturnType<typeof memoryD1>) {}
	prepare(sql: string) {
		return this.inner.prepare(sql);
	}
	batch(s: D1PreparedStatement[]) {
		return this.inner.batch(s);
	}
}

function setup() {
	const inner = memoryD1();
	const a = new Binding(inner) as unknown as D1Database;
	const b = new Binding(inner) as unknown as D1Database;
	instrumentD1(a);
	return { inner, a, b };
}

async function req<T>(fn: () => Promise<T>): Promise<{ out: T; t: RequestTiming }> {
	return withTiming(async (t) => ({ out: await fn(), t }));
}
const meta = (db: D1Database) =>
	db
		.prepare(`SELECT value FROM meta WHERE key = 'k'`)
		.first<{ value: string }>()
		.then((r) => r?.value ?? null);

describe('shared read cache across requests', () => {
	it('answers a second request from memory with only the stamp read', async () => {
		const { a } = setup();
		await a.prepare(`INSERT INTO meta (key, value) VALUES ('k', 'one')`).run();
		const first = await req(() => meta(a));
		const second = await req(() => meta(a));
		expect(second.out).toBe('one');
		expect(first.t.cached).toBe(0);
		expect(second.t.cached).toBe(1);
		expect(second.t.queries).toBe(1); // the stamp read; the value came from memory
	});

	it('sees a single-statement write on the next request', async () => {
		const { a } = setup();
		await a.prepare(`INSERT INTO meta (key, value) VALUES ('k', 'one')`).run();
		await req(() => meta(a));
		await req(() => a.prepare(`UPDATE meta SET value = 'two' WHERE key = 'k'`).run());
		expect((await req(() => meta(a))).out).toBe('two');
	});

	it('sees a batched write (and the batch still returns one result per statement)', async () => {
		const { a } = setup();
		await a.prepare(`INSERT INTO meta (key, value) VALUES ('k', 'one')`).run();
		await req(() => meta(a));
		const { out } = await req(() =>
			a.batch([
				a.prepare(`DELETE FROM meta`),
				a.prepare(`INSERT INTO meta (key, value) VALUES ('k', ?)`).bind('three')
			])
		);
		expect(out).toHaveLength(2);
		expect((await req(() => meta(a))).out).toBe('three');
	});

	it('sees a write made through another Worker (stamp check, not a timer)', async () => {
		const { a, b } = setup();
		await a.prepare(`INSERT INTO meta (key, value) VALUES ('k', 'one')`).run();
		await req(() => meta(a)); // a now holds 'one'
		await req(() => b.prepare(`UPDATE meta SET value = 'from-b' WHERE key = 'k'`).run());
		expect((await req(() => meta(a))).out).toBe('from-b');
		expect((await req(() => meta(b))).out).toBe('from-b');
	});

	it('sees an INSERT ... RETURNING write read through first()', async () => {
		const { a } = setup();
		await a.prepare(`INSERT INTO meta (key, value) VALUES ('k', 'one')`).run();
		await req(() => meta(a));
		await req(() =>
			a
				.prepare(`UPDATE meta SET value = 'ret' WHERE key = 'k' RETURNING value`)
				.first<{ value: string }>()
		);
		expect((await req(() => meta(a))).out).toBe('ret');
	});

	it('sees its own write inside one request', async () => {
		const { a } = setup();
		await a.prepare(`INSERT INTO meta (key, value) VALUES ('k', 'one')`).run();
		await req(() => meta(a));
		const { out } = await req(async () => {
			const before = await meta(a);
			await a.prepare(`UPDATE meta SET value = 'now' WHERE key = 'k'`).run();
			return [before, await meta(a)];
		});
		expect(out).toEqual(['one', 'now']);
	});

	it('keeps a big result, and drops the oldest when the total passes its budget', async () => {
		const { a } = setup();
		const big = 'x'.repeat(Math.floor(MAX_TOTAL_CHARS / 4) + 1000); // four of these do not fit
		for (const k of ['a', 'b', 'c', 'd'])
			await a.prepare(`INSERT INTO meta (key, value) VALUES (?, ?)`).bind(k, big).run();
		const read = (k: string) =>
			req(() => a.prepare(`SELECT value FROM meta WHERE key = ?`).bind(k).first());
		await read('a');
		expect((await read('a')).t.cached).toBe(1); // a big result is kept
		await read('b');
		await read('c');
		await read('d');
		const size = sharedCacheSize(a);
		expect(size.chars).toBeLessThanOrEqual(MAX_TOTAL_CHARS);
		expect(size.entries).toBe(3);
		expect((await read('a')).t.cached).toBe(0); // the oldest went
		expect((await read('d')).t.cached).toBe(1);
	});

	it('never keeps a table that is not shared', async () => {
		const { a } = setup();
		const read = () => a.prepare(`SELECT COUNT(*) AS n FROM audit`).first();
		await req(read);
		const again = await req(read);
		expect(again.t.cached).toBe(0);
	});
});

describe('which statements the cache looks at', () => {
	it('keeps only reads of shared tables', () => {
		expect(sharedReadTables('SELECT * FROM people WHERE name = ?')).toEqual(['people']);
		expect(sharedReadTables('SELECT * FROM services s JOIN away a ON a.service_id = s.id')).toEqual(
			['away', 'services']
		);
		expect(
			sharedReadTables('SELECT * FROM people p JOIN checklist_ticks t ON t.person = p.name')
		).toBe(null);
		expect(sharedReadTables('SELECT * FROM people, audit')).toBe(null);
		expect(sharedReadTables('SELECT 1')).toBe(null);
		expect(sharedReadTables('SELECT * FROM role_grants')).toBe(null);
	});

	it('treats json_each(?) as part of the key, not a table', () => {
		expect(
			sharedReadTables(
				'SELECT service_id, person FROM away WHERE service_id IN (SELECT value FROM json_each(?))'
			)
		).toEqual(['away']);
		expect(
			sharedReadTables(
				'SELECT * FROM services WHERE id IN (SELECT service_id FROM away WHERE person = ?1) OR id IN (SELECT value FROM json_each(?4))'
			)
		).toEqual(['away', 'services']);
		// A table that happens to be named like one is still a table.
		expect(sharedReadTables('SELECT * FROM json_each')).toBe(null);
		expect(
			sharedReadTables('SELECT * FROM away WHERE x IN (SELECT value FROM json_each(?) JOIN audit)')
		).toBe(null);
	});

	it('finds the shared tables a write touches', () => {
		expect(writtenSharedTables('DELETE FROM people')).toEqual(['people']);
		expect(writtenSharedTables('INSERT OR REPLACE INTO documents (a) VALUES (1)')).toEqual([
			'documents'
		]);
		expect(writtenSharedTables('UPDATE meta SET value = 1')).toEqual(['meta']);
		expect(writtenSharedTables('INSERT INTO audit (a) VALUES (1)')).toEqual([]);
	});
});
