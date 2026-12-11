// Read replication (docs/PERFORMANCE.md "Read replication, 2026-12-11"): every statement of a
// request goes through its D1 session, the shared cache still works across requests, and the
// bookmark cookie only ever moves forward.
import { describe, expect, it } from 'vitest';
import { memoryD1Sessions } from './d1-sqlite.testutil';
import { BOOKMARK_COOKIE, bookmarkCookie, sessionStart, validBookmark } from './d1-session';
import { instrumentD1, sessionBookmark, startSession, withTiming } from './timing';

const OLD = '00000001-00000001-00004f7d-feed';
const NEW = '00000002-00000001-00004f7d-feed';

describe('where a session starts', () => {
	it('takes a bookmark, else the primary when signed in, else anywhere', () => {
		expect(sessionStart(OLD, true)).toBe(OLD);
		expect(sessionStart(OLD, false)).toBe(OLD);
		expect(sessionStart(null, true)).toBe('first-primary');
		expect(sessionStart(undefined, false)).toBe('first-unconstrained');
		expect(sessionStart('first-primary; x', true)).toBe('first-primary');
	});

	it('accepts only the shape of a bookmark', () => {
		expect(validBookmark(OLD)).toBe(true);
		expect(validBookmark('<script>')).toBe(false);
		expect(validBookmark('a'.repeat(300))).toBe(false);
		expect(validBookmark('')).toBe(false);
	});
});

describe('the bookmark cookie', () => {
	it('is stored first time, HttpOnly and Secure', () => {
		const c = bookmarkCookie(null, OLD, true)!;
		expect(c.startsWith(`${BOOKMARK_COOKIE}=${OLD};`)).toBe(true);
		expect(c).toContain('HttpOnly');
		expect(c).toContain('Secure');
		expect(c).toContain('SameSite=Lax');
	});

	it('only moves forward', () => {
		expect(bookmarkCookie(OLD, NEW, true)).toContain(NEW);
		expect(bookmarkCookie(NEW, OLD, true)).toBeNull();
		expect(bookmarkCookie(NEW, NEW, true)).toBeNull();
		expect(bookmarkCookie(OLD, null, true)).toBeNull();
	});

	it('is never given to a signed-out visitor, and removed after signing out', () => {
		expect(bookmarkCookie(null, NEW, false)).toBeNull();
		expect(bookmarkCookie(OLD, NEW, false)).toContain('Max-Age=0');
	});
});

describe('statements in a request go through its session', () => {
	it('reads, writes and batches run on the session; outside a request, on the binding', async () => {
		const db = memoryD1Sessions();
		instrumentD1(db);
		await withTiming(async () => {
			startSession(db, 'first-unconstrained');
			await db.prepare('SELECT 1 AS n').first();
			await db
				.prepare(
					`INSERT INTO data_version (name, v) VALUES ('meta', 1) ON CONFLICT (name) DO UPDATE SET v = v + 1`
				)
				.run();
			await db.batch([db.prepare('SELECT 2 AS n'), db.prepare('SELECT 3 AS n')]);
		});
		expect(db.trips.length).toBeGreaterThan(0);
		expect(db.trips.every((t) => t.on === 'session')).toBe(true);
		expect(db.sessions.map((s) => s.constraint)).toEqual(['first-unconstrained']);
		db.trips.length = 0;
		await db.prepare('SELECT 1 AS n').first();
		expect(db.trips).toEqual([{ on: 'primary', sql: 'SELECT 1 AS n' }]);
	});

	it('gives the request the session bookmark, which moves on after a write', async () => {
		const db = memoryD1Sessions();
		instrumentD1(db);
		const marks = await withTiming(async (t) => {
			startSession(db, 'first-primary');
			const before = sessionBookmark(t);
			await db.batch([
				db.prepare(`INSERT INTO data_version (name, v) VALUES ('meta', 1)
					ON CONFLICT (name) DO UPDATE SET v = v + 1`)
			]);
			return [before, sessionBookmark(t)];
		});
		expect(marks[0]! < marks[1]!).toBe(true);
	});

	it('keeps the shared cache across requests, with stamps read through each session', async () => {
		const db = memoryD1Sessions();
		instrumentD1(db);
		const read = () => db.prepare(`SELECT slug FROM documents WHERE kind = ?`).bind('page').all();
		const first = await withTiming(async (t) => {
			startSession(db, 'first-unconstrained');
			await read();
			return t;
		});
		expect(first.cached).toBe(0);
		db.trips.length = 0;
		const second = await withTiming(async (t) => {
			startSession(db, 'first-unconstrained');
			await read();
			return t;
		});
		// A new session object, the same cache: the data came from memory, only the stamps were read.
		expect(second.cached).toBe(1);
		expect(db.trips).toEqual([{ on: 'session', sql: 'SELECT name, v FROM data_version' }]);
		expect(db.sessions).toHaveLength(2);
	});

	it('leaves a binding without withSession alone', async () => {
		const plain = { prepare: () => null };
		await withTiming(async (t) => {
			startSession(plain, 'first-primary');
			expect(t.session).toBeUndefined();
			expect(sessionBookmark(t)).toBeNull();
		});
	});
});
