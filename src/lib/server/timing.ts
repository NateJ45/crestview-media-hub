// Request timing and the per-request read cache (docs/PERFORMANCE.md).
//
// Timing: how many D1 calls a request makes and how long they take, sent back as a
// Server-Timing header and logged when a request is slow. Counts and times only: never SQL
// text, bound values, a person or a path's query string.
//
// Read cache: layouts and loaders each ask D1 for what they need, so one page used to send the
// same SELECT (the same SQL and the same bound values) many times. Within one request an
// identical read now shares one round trip, and every caller gets its own copy of the result.
// Any write (`run`, `batch`, or a statement that is not a plain read) empties the cache before
// and after it runs, so a read after a write always goes to D1. Nothing outlives the request.
//
// Shared cache (docs/PERFORMANCE.md "Shared cache, 2026-12-04"): a plain read that touches only
// the tables in SHARED_TABLES (published documents, the Sheet mirror) is also kept in the
// Worker's memory between requests, checked against the `data_version` stamps, one tiny read a
// request that every cacheable read shares. Every write to those tables bumps its stamp (in the
// same batch, or right after a single statement), so after any write the next request from anyone,
// in any Worker, reads D1 again. Nothing person-specific is kept: only these tables, keyed by
// the SQL and bound values.
//
// Read replication (docs/PERFORMANCE.md "Read replication, 2026-12-11"): a request's statements
// go through one D1 session (`withSession`), started in hooks.server.ts from the person's bookmark,
// so reads may come from a nearby replica and a person still reads their own writes. Code keeps
// calling `env.DB`: the wrapped `prepare` and `batch` hand the work to the request's session.
// The shared cache stays keyed by the binding, and its stamps are read through the same session
// as the data they guard.
//
// The D1 binding is shared by every request in an isolate, so both live in a per-request
// AsyncLocalStorage store (`nodejs_als` in wrangler.jsonc), never a module variable.
import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestTiming = {
	start: number;
	/** D1 round trips actually made. */
	queries: number;
	/** Every call's time added up (calls that overlap count twice). */
	dbMs: number;
	/** Wall time with at least one D1 call in flight: what the request really waited. */
	dbWait: number;
	/** Calls in flight now, and when the current stretch of waiting began. */
	open: number;
	openedAt: number;
	/** Reads answered from this request's cache instead of D1. */
	shared: number;
	/** Reads answered from the Worker's memory, checked against the stamps. */
	cached: number;
	/** Reads that rode in a shared batch (each batch counts once in `queries`). */
	batched: number;
	reads: Map<string, Promise<unknown>>;
	/** This request's D1 session and the binding it was opened on (startSession). */
	session?: D1Like;
	sessionDb?: object;
	/** Housekeeping already done in this request (oncePerRequest). */
	once: Map<string, Promise<unknown>>;
};

const store = new AsyncLocalStorage<RequestTiming>();

/** Runs `fn` with a fresh timing store and an empty read cache. */
export function withTiming<T>(fn: (t: RequestTiming) => T): T {
	const t: RequestTiming = {
		start: Date.now(),
		queries: 0,
		dbMs: 0,
		dbWait: 0,
		open: 0,
		openedAt: 0,
		shared: 0,
		cached: 0,
		batched: 0,
		reads: new Map(),
		once: new Map()
	};
	return store.run(t, () => fn(t));
}

type D1Like = { prepare: AnyFn; batch: AnyFn; getBookmark?: () => string | null };

/**
 * Opens this request's D1 session on `db` (a bookmark, 'first-primary' or 'first-unconstrained'):
 * from now on every statement the request runs on `db` goes through it. A binding without
 * `withSession` (tests, an old runtime) is left as it is. Outside a request it does nothing.
 */
export function startSession(db: unknown, constraint: string): void {
	const t = store.getStore();
	const open = (db as { withSession?: (c: string) => unknown } | null)?.withSession;
	if (!t || typeof open !== 'function') return;
	try {
		t.session = open.call(db, constraint) as D1Like;
		t.sessionDb = db as object;
	} catch {
		// A bookmark D1 will not take (too old, malformed): start where the primary is.
		t.session = open.call(db, 'first-primary') as D1Like;
		t.sessionDb = db as object;
	}
}

/** The newest bookmark this request's session has seen, or null without a session. */
export function sessionBookmark(t: RequestTiming): string | null {
	try {
		return t.session?.getBookmark?.() ?? null;
	} catch {
		return null;
	}
}

/** Our own wrappers, so a session that shares the binding's prototype runs the original. */
const wrappers = new WeakSet<object>();

/** Runs a binding's `prepare` or `batch` on the request's session when it has one. */
function onSession(db: object, name: 'prepare' | 'batch', orig: AnyFn, args: unknown[]): unknown {
	const t = store.getStore();
	const s = t && t.sessionDb === db ? t.session : undefined;
	if (!s || (s as object) === db) return orig.apply(db, args);
	const own = s[name];
	const fn = typeof own === 'function' && !wrappers.has(own) ? own : orig;
	return fn.apply(s, args);
}

/** Adds one D1 round trip that took `ms` to the current request, if there is one. */
export function noteQuery(ms: number, count = 1): void {
	const t = store.getStore();
	if (!t) return;
	t.queries += count;
	t.dbMs += ms;
}

/**
 * Runs a housekeeping write (closing expired swaps, say) at most once per request: several
 * loaders of one page each asked for it. Outside a request it simply runs.
 */
export function oncePerRequest<T>(key: string, fn: () => Promise<T>): Promise<T> {
	const t = store.getStore();
	if (!t) return fn();
	const had = t.once.get(key) as Promise<T> | undefined;
	if (had) return had;
	const p = fn();
	t.once.set(key, p);
	p.catch(() => t.once.delete(key));
	return p;
}

/** Empties the current request's read cache (any write does this itself). */
export function forgetReads(): void {
	store.getStore()?.reads.clear();
}

/**
 * Local measuring only (docs/PERFORMANCE.md "Measuring locally"): a pause before every D1 call,
 * so a local build waits per round trip the way production does. Set from `D1_SIM_MS` in
 * `.dev.vars` and honoured only for requests to localhost (hooks.server.ts); 0 everywhere else.
 */
let simMs = 0;
export function simulateD1Latency(ms: number): void {
	simMs = ms > 0 && ms <= 500 ? ms : 0;
}

async function timed<T>(run: () => Promise<T>, count = 1): Promise<T> {
	const t = store.getStore();
	if (t && t.open++ === 0) t.openedAt = performance.now();
	const s = performance.now();
	try {
		if (simMs && t) await new Promise((r) => setTimeout(r, simMs));
		return await run();
	} finally {
		const end = performance.now();
		noteQuery(end - s, count);
		if (t && --t.open === 0) t.dbWait += end - t.openedAt;
	}
}

/** A plain read: SELECT or WITH ... SELECT, no RETURNING, one statement. */
export function isPlainRead(sql: string): boolean {
	const s = sql.trim().toUpperCase();
	if (!(s.startsWith('SELECT') || s.startsWith('WITH'))) return false;
	return !/\b(INSERT|UPDATE|DELETE|REPLACE|RETURNING|PRAGMA)\b/.test(s) && !s.includes(';');
}

/** Tables whose reads outlive a request. Never a table that names a person's own rows. */
export const SHARED_TABLES: ReadonlySet<string> = new Set([
	'documents',
	'people',
	'services',
	'away',
	'draft',
	'training',
	'checklists',
	'meta',
	// Who may sign in, from the hub (av-access.ts): the leaders list and the switch, no person's own rows.
	'av_leaders',
	'av_access',
	// Places and services (catalog.ts): church settings, no person's own rows.
	'places',
	'service_changes',
	'date_changes',
	'service_types',
	'jobs',
	// Marks for jobs added in the hub, read with `training`.
	'job_marks',
	'type_jobs',
	// The teams' own words (teams-db.ts): church settings, no person's own rows.
	'teams',
	// Which parts each team has (team-features.ts).
	'team_features',
	// The guides (wiki.ts): content everyone with the Academy reads, like `documents`.
	'wiki_pages'
]);
/**
 * Tables whose writes also raise a `data_version` counter, though their rows are NEVER kept by the
 * shared cache: they hold people's own rows. The counter lets `keptWhile` hold something built from
 * them (chat's list of people) exactly until one of them changes, in any Worker. Keep tables that
 * are written all day (heartbeats, reads, messages) out of here: each write costs one more statement.
 */
export const STAMPED_TABLES: Set<string> = new Set([
	'profiles',
	'role_grants',
	'team_members',
	'minors',
	'away_dates',
	'newcomer_welcome',
	'av_people',
	'user',
	// The band's services, places and answers: the Services list counts open places from them
	// (service-page/open-places.ts). Written when a leader or a player does something, never all day.
	'band_services',
	'band_slots',
	'band_confirmations',
	'band_declines'
]);
/** For a table only one module may name (guardians.ts): that module adds it as it loads. */
export function stampTable(name: string): string {
	STAMPED_TABLES.add(name);
	return name;
}
const stampedTable = (n: string) => SHARED_TABLES.has(n) || STAMPED_TABLES.has(n);
const MAX_SHARED_ENTRIES = 300;
/** One result may be big (the course list is about a megabyte); the whole cache has a budget. */
export const MAX_ENTRY_CHARS = 4_000_000;
export const MAX_TOTAL_CHARS = 12_000_000;
/** Safety net only: a copy this old is read again even if its stamps still match. */
const MAX_AGE_MS = 30 * 60_000;

type SharedEntry = {
	stamps: number[];
	tables: string[];
	value: unknown;
	at: number;
	/** Its JSON length, counted against MAX_TOTAL_CHARS. */
	size: number;
};
const sharedCaches = new WeakMap<object, Map<string, SharedEntry>>();
const sharedTotals = new WeakMap<object, number>();

function dropEntry(cache: Map<string, SharedEntry>, key: string): void {
	const e = cache.get(key);
	if (!e) return;
	cache.delete(key);
	sharedTotals.set(cache, (sharedTotals.get(cache) ?? 0) - e.size);
}

function putEntry(cache: Map<string, SharedEntry>, key: string, e: SharedEntry): void {
	dropEntry(cache, key);
	cache.set(key, e);
	let total = (sharedTotals.get(cache) ?? 0) + e.size;
	sharedTotals.set(cache, total);
	// The oldest entries go first, until both the count and the size fit.
	while (cache.size > MAX_SHARED_ENTRIES || (total > MAX_TOTAL_CHARS && cache.size > 1)) {
		dropEntry(cache, cache.keys().next().value as string);
		total = sharedTotals.get(cache) ?? 0;
	}
}

/** Entries and total size of a binding's shared cache (tests). */
export function sharedCacheSize(db: object): { entries: number; chars: number } {
	const c = sharedCaches.get(db);
	return { entries: c?.size ?? 0, chars: c ? (sharedTotals.get(c) ?? 0) : 0 };
}
const dbOf = new WeakMap<object, object>();

/** Tables a read depends on, or null when it is not only SHARED_TABLES (or hard to parse). */
export function sharedReadTables(sql: string): string[] | null {
	if (/\bFROM\s+[\w."`[\]]+\s*,/i.test(sql) || /\bJOIN\s*\(/i.test(sql)) return null;
	const names = new Set<string>();
	for (const m of sql.matchAll(/\b(?:FROM|JOIN)\s+["`[]?(\w+)(\s*\()?/gi)) {
		// json_each(?) and json_tree(?) read only the bound value, which is part of the key.
		if (m[2] && /^json_(each|tree)$/i.test(m[1])) continue;
		names.add(m[1]);
	}
	if (!names.size) return null;
	for (const n of names) if (!SHARED_TABLES.has(n)) return null;
	return [...names].sort();
}

/** Shared and stamped tables a statement writes (INSERT, REPLACE, UPDATE, DELETE), from its SQL. */
export function writtenSharedTables(sql: string): string[] {
	const out = new Set<string>();
	const re =
		/\b(?:INSERT\s+(?:OR\s+\w+\s+)?INTO|REPLACE\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+["`[]?(\w+)/gi;
	for (const m of sql.matchAll(re)) if (stampedTable(m[1])) out.add(m[1]);
	return [...out];
}

const BUMP = `INSERT INTO data_version (name, v) VALUES (?, 1) ON CONFLICT (name) DO UPDATE SET v = v + 1`;

async function readStamps(db: D1Database): Promise<Map<string, number>> {
	const rows = await db
		.prepare('SELECT name, v FROM data_version')
		.all<{ name: string; v: number }>();
	return new Map(rows.results.map((r) => [r.name, r.v]));
}

function dropShared(db: object, tables: string[]): void {
	const c = sharedCaches.get(db);
	if (!c) return;
	for (const [k, e] of c) if (e.tables.some((t) => tables.includes(t))) dropEntry(c, k);
}

const READS = ['first', 'all', 'raw'] as const;
const patched = new WeakSet<object>();
const inFlight = new WeakSet<object>();
/** The SQL and bound values of each statement, for the cache key. */
const sqlOf = new WeakMap<object, string>();
const paramsOf = new WeakMap<object, unknown[]>();

type AnyFn = (...a: unknown[]) => unknown;

function keyFor(stmt: object, method: string, args: unknown[]): string | null {
	const sql = sqlOf.get(stmt);
	if (!sql || !isPlainRead(sql)) return null;
	try {
		return `${method}\u0000${sql}\u0000${JSON.stringify(paramsOf.get(stmt) ?? [])}\u0000${JSON.stringify(args)}`;
	} catch {
		return null; // a value JSON cannot write (a BigInt, a buffer): not cached
	}
}

function patchStatement(stmt: object): void {
	const proto = Object.getPrototypeOf(stmt) as Record<string, unknown> | null;
	if (!proto || patched.has(proto)) return;
	patched.add(proto);
	const bind = proto.bind;
	if (typeof bind === 'function')
		proto.bind = function (this: object, ...a: unknown[]) {
			const next = (bind as AnyFn).apply(this, a);
			if (next && typeof next === 'object') {
				const sql = sqlOf.get(this);
				if (sql) sqlOf.set(next, sql);
				paramsOf.set(next, a);
				const d = dbOf.get(this);
				if (d) dbOf.set(next, d);
			}
			return next;
		};
	for (const name of [...READS, 'run'] as const) {
		const orig = proto[name];
		if (typeof orig !== 'function') continue;
		proto[name] = function (this: object, ...a: unknown[]) {
			// `first` may call `all` on the same statement inside the runtime: count it once.
			if (inFlight.has(this)) return (orig as AnyFn).apply(this, a);
			const t = store.getStore();
			const key = t && name !== 'run' ? keyFor(this, name, a) : null;
			if (t && key) {
				const hit = t.reads.get(key);
				if (hit) {
					t.shared++;
					return hit.then((r) => structuredClone(r));
				}
			} else if (t) {
				t.reads.clear();
				const d = dbOf.get(this);
				if (d) sendQueued(t, d);
			}
			const db = dbOf.get(this);
			const sql = sqlOf.get(this) ?? '';
			const tables = t && key && db ? sharedReadTables(sql) : null;
			const alone = () => {
				inFlight.add(this);
				return timed(() => (orig as AnyFn).apply(this, a) as Promise<unknown>).finally(() =>
					inFlight.delete(this)
				);
			};
			const run = () => {
				// Plain reads in a request ride in one round trip with the reads started beside them.
				return t && key && db && batching && (name === 'all' || name === 'first')
					? batchedRead(db, this, name, a, alone)
					: alone();
			};
			let p: Promise<unknown>;
			if (t && key && db && tables) {
				p = sharedRead(t, db as D1Database, key, tables, run);
			} else {
				p = run();
				// A write to a shared table (also an INSERT ... RETURNING read as first/all) bumps its stamp.
				const written = db && !key ? writtenSharedTables(sql) : [];
				if (written.length)
					p = p.then(async (r) => {
						dropShared(db!, written);
						t?.reads.clear();
						await bumpStamps(db as D1Database, written);
						return r;
					});
			}
			if (t && key) {
				t.reads.set(key, p);
				p.catch(() => t.reads.delete(key));
				return p.then((r) => structuredClone(r));
			}
			if (t) p.finally(() => t.reads.clear()).catch(() => {});
			return p;
		};
	}
}

// One round trip for reads started together (docs/PERFORMANCE.md "One round trip for reads
// started together"). D1 answers one database's statements one at a time, and each call from the
// Worker is a round trip of its own, so twenty reads a page fires at once used to wait for twenty
// trips. Plain reads (`all`, `first`) asked for within a few microtasks of each other, in one
// request, now go to D1 as one `batch`. Only reads: a write, `raw` or anything outside a request
// runs on its own, as before. If the batch fails, each read runs again on its own, so one broken
// query fails only its own caller.
let batching = false;
/** Set per request in hooks.server.ts (off locally with D1_BATCH=off); off in tests by default. */
export function setBatching(on: boolean): void {
	batching = on;
}

const MAX_BATCH = 50;
/** Microtask hops to wait for more reads before sending: cheap, and catches Promise.all fan-outs. */
const HOPS = 3;
type Queued = {
	stmt: object;
	name: 'all' | 'first';
	args: unknown[];
	alone: () => Promise<unknown>;
	resolve: (v: unknown) => void;
	reject: (e: unknown) => void;
};
/** Queues per request (never shared between requests), then per database binding. */
const queues = new WeakMap<object, Map<object, Queued[]>>();
const origBatch = new WeakMap<object, AnyFn>();

function batchedRead(
	db: object,
	stmt: object,
	name: string,
	args: unknown[],
	alone: () => Promise<unknown>
): Promise<unknown> {
	const t = store.getStore();
	const raw = origBatch.get(Object.getPrototypeOf(db) as object);
	if (!t || !raw) return alone();
	let byDb = queues.get(t);
	if (!byDb) queues.set(t, (byDb = new Map()));
	return new Promise((resolve, reject) => {
		let q = byDb.get(db);
		if (!q) {
			const list: Queued[] = [];
			q = list;
			byDb.set(db, list);
			let wait = Promise.resolve();
			for (let i = 0; i < HOPS; i++) wait = wait.then(() => {});
			void wait.then(() => sendQueued(t, db));
		}
		q.push({ stmt, name: name as Queued['name'], args, alone, resolve, reject });
	});
}

/**
 * Sends this request's waiting reads for `db` now. A write calls it first, so reads asked for
 * before the write still reach D1 before it, as they did one by one.
 */
function sendQueued(t: RequestTiming | undefined, db: object): void {
	const list = t && queues.get(t)?.get(db);
	if (!t || !list) return;
	queues.get(t)!.delete(db);
	const raw = origBatch.get(Object.getPrototypeOf(db) as object)!;
	for (let i = 0; i < list.length; i += MAX_BATCH) sendBatch(db, raw, list.slice(i, i + MAX_BATCH));
}

function sendBatch(db: object, raw: AnyFn, chunk: Queued[]): void {
	const retryEach = () => chunk.forEach((c) => c.alone().then(c.resolve, c.reject));
	if (chunk.length === 1) return retryEach();
	const t = store.getStore();
	if (t) t.batched += chunk.length;
	// The runtime's batch must never come back through the patched methods as a fresh read.
	for (const c of chunk) inFlight.add(c.stmt);
	timed(
		() =>
			onSession(db, 'batch', raw, [chunk.map((c) => c.stmt)]) as Promise<{ results?: unknown[] }[]>
	)
		.finally(() => chunk.forEach((c) => inFlight.delete(c.stmt)))
		.then((results) => {
			if (!Array.isArray(results) || results.length !== chunk.length) return retryEach();
			chunk.forEach((c, i) => {
				try {
					c.resolve(shapeOf(c, results[i]));
				} catch (e) {
					c.reject(e);
				}
			});
		}, retryEach);
}

/** What `all()` or `first(column?)` would have returned, from the statement's batch result. */
export function shapeOf(c: { name: string; args: unknown[] }, r: { results?: unknown[] }): unknown {
	if (c.name === 'all') return r;
	const row = (r?.results?.[0] ?? null) as Record<string, unknown> | null;
	const col = c.args[0];
	if (typeof col !== 'string' || row === null) return row;
	if (!(col in row)) throw new Error(`D1_COLUMN_NOTFOUND: Column not found (${col})`);
	return row[col];
}

let sharedOff = false;
/** Local measuring only (SHARED_CACHE=off in .dev.vars, localhost requests): skip the shared cache. */
export function setSharedCache(on: boolean): void {
	sharedOff = !on;
}

/** Reads the stamps once (shared by the request's read cache), then serves or fills the Worker's copy. */
async function sharedRead(
	t: RequestTiming,
	db: D1Database,
	key: string,
	tables: string[],
	run: () => Promise<unknown>
): Promise<unknown> {
	if (sharedOff) return run();
	let stamps: Map<string, number>;
	try {
		stamps = await readStamps(db);
	} catch {
		return run(); // no stamp table yet (before the migration): never cached
	}
	const seen = tables.map((n) => stamps.get(n) ?? 0);
	let cache = sharedCaches.get(db);
	if (!cache) sharedCaches.set(db, (cache = new Map()));
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < MAX_AGE_MS && hit.stamps.every((v, i) => v === seen[i])) {
		t.cached++;
		cache.delete(key); // refresh its place: the oldest entry goes first (same size)
		cache.set(key, hit);
		return hit.value;
	}
	const value = await run();
	let size = 0;
	try {
		size = JSON.stringify(value)?.length ?? 0;
	} catch {
		size = Infinity;
	}
	if (size <= MAX_ENTRY_CHARS)
		putEntry(cache, key, {
			stamps: seen,
			tables,
			value: structuredClone(value),
			at: Date.now(),
			size
		});
	return value;
}

type Kept = { stamps: string; at: number; value: Promise<unknown> };
const keptValues = new WeakMap<object, Map<string, Kept>>();
const MAX_KEPT = 50;

/**
 * Something built from several tables, kept in this Worker until one of `tables` changes: the
 * counters are read first (the request's one stamp read), and the copy is used only while every
 * one of them is what it was. So a change by one person is in the next person's answer, whichever
 * Worker they reach, with no timer to wait out. `tables` must name EVERY table `load` reads, each
 * in SHARED_TABLES or STAMPED_TABLES (anything else throws, so a missing counter is never silent),
 * and `key` everything else it depends on (the day). The value is shared by every request: treat it
 * as read only, and cut it down to what a viewer may see on the way out, never here.
 * Requests that arrive while it is being built wait for the one build. A failed build is not kept.
 */
export async function keptWhile<T>(
	db: D1Database,
	key: string,
	tables: readonly string[],
	load: () => Promise<T>
): Promise<T> {
	const unknown = tables.find((n) => !stampedTable(n));
	if (unknown) throw new Error(`${unknown} has no data_version counter (timing.ts)`);
	// A binding the wrapper does not sit on (a test, a script) raises no counters: never kept.
	if (sharedOff || !patched.has(Object.getPrototypeOf(db) as object)) return load();
	let stamps: string;
	try {
		const all = await readStamps(db);
		stamps = tables.map((n) => all.get(n) ?? 0).join();
	} catch {
		return load();
	}
	let kept = keptValues.get(db);
	if (!kept) keptValues.set(db, (kept = new Map()));
	const hit = kept.get(key);
	if (hit && hit.stamps === stamps && Date.now() - hit.at < MAX_AGE_MS) {
		const t = store.getStore();
		if (t) t.cached++;
		return hit.value as Promise<T>;
	}
	const entry: Kept = { stamps, at: Date.now(), value: load() };
	kept.delete(key);
	kept.set(key, entry);
	while (kept.size > MAX_KEPT) kept.delete(kept.keys().next().value as string);
	entry.value.catch(() => {
		if (kept.get(key) === entry) kept.delete(key);
	});
	return entry.value as Promise<T>;
}

async function bumpStamps(db: D1Database, tables: string[]): Promise<void> {
	// Through the patched prepare and batch: a plain write that clears this request's reads.
	// data_version is not a shared table, so it does not bump itself.
	await db.batch(tables.map((n) => db.prepare(BUMP).bind(n)));
}

/**
 * Wraps the D1 binding's prototype once per isolate so every statement run is counted and
 * plain reads are shared within a request. Safe to call on every request; a binding without
 * the expected shape is left alone.
 */
export function instrumentD1(db: unknown): void {
	if (!db || typeof db !== 'object') return;
	const proto = Object.getPrototypeOf(db) as Record<string, unknown> | null;
	if (!proto || patched.has(proto)) return;
	const prepare = proto.prepare;
	const batch = proto.batch;
	if (typeof prepare !== 'function') return;
	patched.add(proto);
	proto.prepare = function (this: unknown, ...a: unknown[]) {
		const stmt = onSession(this as object, 'prepare', prepare as AnyFn, a);
		if (stmt && typeof stmt === 'object') {
			patchStatement(stmt);
			sqlOf.set(stmt, String(a[0]));
			dbOf.set(stmt, this as object);
		}
		return stmt;
	};
	wrappers.add(proto.prepare as object);
	if (typeof batch === 'function') origBatch.set(proto, batch as AnyFn);
	if (typeof batch === 'function')
		proto.batch = function (this: unknown, ...a: unknown[]) {
			const t = store.getStore();
			const list = Array.isArray(a[0]) ? (a[0] as object[]) : null;
			// A batch of plain reads changes nothing, so what the request already read still stands. One
			// such batch on every page used to empty the request's reads several times over
			// (docs/PERFORMANCE.md "Full pass, 2026-12-19").
			const readOnly = !!list?.length && list.every((x) => isPlainRead(sqlOf.get(x) ?? ''));
			if (!readOnly) t?.reads.clear();
			sendQueued(t, this as object);
			// Writes to shared tables carry their stamp bumps in the same batch: one round trip, and the
			// data and its stamp change together.
			const written = list
				? [...new Set(list.flatMap((x) => writtenSharedTables(sqlOf.get(x) ?? '')))]
				: [];
			let args = a;
			if (list && written.length) {
				const bumps = written.map((n) => (this as D1Database).prepare(BUMP).bind(n));
				args = [[...list, ...bumps], ...a.slice(1)];
			}
			const p = timed(
				() => onSession(this as object, 'batch', batch as AnyFn, args) as Promise<unknown>
			).then((r) => {
				if (!written.length) return r;
				dropShared(this as object, written);
				return Array.isArray(r) ? r.slice(0, list!.length) : r;
			});
			if (t && !readOnly) p.finally(() => t.reads.clear()).catch(() => {});
			return p;
		};
	if (typeof batch === 'function') wrappers.add(proto.batch as object);
}

/** The Server-Timing header value for a finished request. */
export function serverTiming(t: RequestTiming, now = Date.now()): string {
	// Calls still running when the response leaves count up to now.
	const wait = Math.round(t.dbWait + (t.open > 0 ? performance.now() - t.openedAt : 0));
	const sum = Math.round(t.dbMs);
	const batched = t.batched ? `, ${t.batched} batched` : '';
	return `db;dur=${wait};desc="${t.queries} queries, ${t.shared} shared, ${t.cached} cached${batched}, ${sum}ms summed", total;dur=${now - t.start}`;
}

/** The Server-Timing value for a response, or null for a signed-out request: on the public sign-in
 *  pages the query count would differ for an address on the Roster and one that is not. */
export function timingFor(t: RequestTiming, signedIn: boolean, now = Date.now()): string | null {
	return signedIn ? serverTiming(t, now) : null;
}

/** A request worth a log line: slower than this many milliseconds. */
export const SLOW_MS = 1000;
