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
	reads: Map<string, Promise<unknown>>;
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
		reads: new Map(),
		once: new Map()
	};
	return store.run(t, () => fn(t));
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
			} else if (t) t.reads.clear();
			inFlight.add(this);
			const p = timed(() => (orig as AnyFn).apply(this, a) as Promise<unknown>).finally(() =>
				inFlight.delete(this)
			);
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
		const stmt = (prepare as AnyFn).apply(this, a);
		if (stmt && typeof stmt === 'object') {
			patchStatement(stmt);
			sqlOf.set(stmt, String(a[0]));
		}
		return stmt;
	};
	if (typeof batch === 'function')
		proto.batch = function (this: unknown, ...a: unknown[]) {
			const t = store.getStore();
			t?.reads.clear();
			const p = timed(() => (batch as AnyFn).apply(this, a) as Promise<unknown>);
			if (t) p.finally(() => t.reads.clear()).catch(() => {});
			return p;
		};
}

/** The Server-Timing header value for a finished request. */
export function serverTiming(t: RequestTiming, now = Date.now()): string {
	// Calls still running when the response leaves count up to now.
	const wait = Math.round(t.dbWait + (t.open > 0 ? performance.now() - t.openedAt : 0));
	const sum = Math.round(t.dbMs);
	return `db;dur=${wait};desc="${t.queries} queries, ${t.shared} shared, ${sum}ms summed", total;dur=${now - t.start}`;
}

/** The Server-Timing value for a response, or null for a signed-out request: on the public sign-in
 *  pages the query count would differ for an address on the Roster and one that is not. */
export function timingFor(t: RequestTiming, signedIn: boolean, now = Date.now()): string | null {
	return signedIn ? serverTiming(t, now) : null;
}

/** A request worth a log line: slower than this many milliseconds. */
export const SLOW_MS = 1000;
