// A few seconds of memory for reads that are the same for everyone for a moment (the rail's
// "Needs you" count, the bell's list). Held per isolate and per database object, so tests with
// their own databases never share it. Any request that is not a GET or HEAD clears it before
// and after (hooks.server.ts), so the person who just changed something sees it at once; other
// isolates catch up when the entry ages out. Rejections are never kept.
//
// An entry past its window but younger than STALE_MS is answered at once and rebuilt in the
// background (`setBackground`, waitUntil in hooks.server.ts), so no page waits for the rebuild
// (docs/PERFORMANCE.md "The slow request in four"). Inside a request (`deferAfter`) the rebuild
// starts only once the response is built: D1 runs one database's queries one at a time, so a
// rebuild beside the page's own reads would still hold them up. After a write (a new
// generation), with no background runner, or past STALE_MS, the request waits for a fresh load.
import { AsyncLocalStorage } from 'node:async_hooks';

const TTL_MS = 20_000;
const STALE_MS = 5 * 60_000;
const MAX_ENTRIES = 200;
/** afterResponse starts its read by itself after this long, whatever happens to the response. */
const LATER_MAX_MS = 3_000;

interface Entry {
	at: number;
	gen: number;
	value: Promise<unknown>;
	/** A background rebuild is queued or running for this entry. */
	refreshing?: boolean;
}

type Job = () => Promise<unknown>;

const stores = new WeakMap<object, Map<string, Entry>>();
const deferred = new AsyncLocalStorage<Job[]>();
let generation = 0;
let background: ((p: Promise<unknown>) => void) | null = null;

/** How a rebuild outlives the response (waitUntil); null turns stale answers off. */
export function setBackground(run: ((p: Promise<unknown>) => void) | null): void {
	background = run;
}

/** Runs `fn` (the request); rebuilds asked for inside it wait in `jobs` until it returns. */
export async function deferAfter<T>(fn: () => Promise<T>): Promise<{ value: T; jobs: Job[] }> {
	const jobs: Job[] = [];
	const value = await deferred.run(jobs, fn);
	return { value, jobs };
}

/**
 * Runs `read` once the response is built (inside a request; at once outside one), for a value
 * the page streams (stream.ts `streamedLater`): the frame's counts start after the page's own
 * reads have gone out instead of queueing in front of them (D1 runs one database's queries one
 * at a time). docs/PERFORMANCE.md "The frame load, 2026-12-10".
 */
export function afterResponse<T>(
	read: () => Promise<T>,
	/** Ahead of what is already waiting: part of the page's own content, before the frame's counts. */
	{ first = false }: { first?: boolean } = {}
): Promise<T> {
	const queue = deferred.getStore();
	if (!queue) return read();
	let started = false;
	let done!: Promise<T>;
	const out = new Promise<T>((resolve, reject) => {
		const start = () => {
			if (started) return done;
			started = true;
			done = read();
			done.then(resolve, reject);
			return done;
		};
		if (first) queue.unshift(start);
		else queue.push(start);
		// A safety net: if nothing runs the queue (a response that never finished building), start
		// anyway, so a streamed value can never hang the page.
		setTimeout(start, LATER_MAX_MS);
	});
	return out;
}

/** Forget everything held (a write may have changed the answers). */
export function clearShortCache(): void {
	generation++;
}

export function shortCached<T>(
	db: object,
	key: string,
	load: () => Promise<T>,
	opts: { fresh?: boolean; ttl?: number; now?: number } = {}
): Promise<T> {
	const now = opts.now ?? Date.now();
	const ttl = opts.ttl ?? TTL_MS;
	let store = stores.get(db);
	if (!store) {
		store = new Map();
		stores.set(db, store);
	}
	const kept = store;
	const hit = kept.get(key);
	if (hit && !opts.fresh && hit.gen === generation) {
		const age = now - hit.at;
		if (age < ttl) return hit.value as Promise<T>;
		// Stale but recent: answer with it, rebuild once in the background.
		const runner = background;
		if (runner && age < STALE_MS) {
			if (!hit.refreshing) {
				hit.refreshing = true;
				const gen = generation;
				const job: Job = () =>
					load().then(
						(v) => {
							// A write during the rebuild made it out of date: leave the store alone.
							if (kept.get(key) === hit && gen === generation)
								kept.set(key, { at: now, gen, value: Promise.resolve(v) });
							else hit.refreshing = false;
						},
						() => {
							hit.refreshing = false;
						}
					);
				const queue = deferred.getStore();
				if (queue) queue.push(job);
				else runner(job());
			}
			return hit.value as Promise<T>;
		}
	}
	const value = load();
	const entry: Entry = { at: now, gen: generation, value };
	kept.set(key, entry);
	if (kept.size > MAX_ENTRIES) {
		for (const [k, e] of kept) if (now - e.at >= STALE_MS) kept.delete(k);
	}
	value.catch(() => {
		if (kept.get(key) === entry) kept.delete(key);
	});
	return value;
}
