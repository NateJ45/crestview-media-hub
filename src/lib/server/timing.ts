// Request timing (docs/PERFORMANCE.md): how many D1 calls a request makes and how long they
// take, sent back as a Server-Timing header and logged when a request is slow. Counts and
// times only: never SQL text, bound values, a person or a path's query string.
//
// The D1 binding is shared by every request in an isolate, so the numbers go into a per-request
// AsyncLocalStorage store (`nodejs_als` in wrangler.jsonc), never a module variable.
import { AsyncLocalStorage } from 'node:async_hooks';

export type RequestTiming = { start: number; queries: number; dbMs: number };

const store = new AsyncLocalStorage<RequestTiming>();

/** Runs `fn` with a fresh timing store. */
export function withTiming<T>(fn: (t: RequestTiming) => T): T {
	const t: RequestTiming = { start: Date.now(), queries: 0, dbMs: 0 };
	return store.run(t, () => fn(t));
}

/** Adds one D1 round trip that took `ms` to the current request, if there is one. */
export function noteQuery(ms: number, count = 1): void {
	const t = store.getStore();
	if (!t) return;
	t.queries += count;
	t.dbMs += ms;
}

async function timed<T>(run: () => Promise<T>, count = 1): Promise<T> {
	const s = performance.now();
	try {
		return await run();
	} finally {
		noteQuery(performance.now() - s, count);
	}
}

const RUNS = ['first', 'all', 'run', 'raw'] as const;
const patched = new WeakSet<object>();
const inFlight = new WeakSet<object>();

type AnyFn = (...a: unknown[]) => unknown;

function patchStatement(stmt: object): void {
	const proto = Object.getPrototypeOf(stmt) as Record<string, unknown> | null;
	if (!proto || patched.has(proto)) return;
	patched.add(proto);
	for (const name of RUNS) {
		const orig = proto[name];
		if (typeof orig !== 'function') continue;
		proto[name] = function (this: object, ...a: unknown[]) {
			// `first` may call `all` on the same statement inside the runtime: count it once.
			if (inFlight.has(this)) return (orig as AnyFn).apply(this, a);
			inFlight.add(this);
			return timed(() => (orig as AnyFn).apply(this, a) as Promise<unknown>).finally(() =>
				inFlight.delete(this)
			);
		};
	}
}

/**
 * Wraps the D1 binding's prototype once per isolate so every statement run is counted.
 * Safe to call on every request; a binding without the expected shape is left alone.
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
		if (stmt && typeof stmt === 'object') patchStatement(stmt);
		return stmt;
	};
	if (typeof batch === 'function')
		proto.batch = function (this: unknown, ...a: unknown[]) {
			return timed(() => (batch as AnyFn).apply(this, a) as Promise<unknown>);
		};
}

/** The Server-Timing header value for a finished request. */
export function serverTiming(t: RequestTiming, now = Date.now()): string {
	const db = Math.round(t.dbMs);
	return `db;dur=${db};desc="${t.queries} queries", total;dur=${now - t.start}`;
}

/** A request worth a log line: slower than this many milliseconds. */
export const SLOW_MS = 1000;
