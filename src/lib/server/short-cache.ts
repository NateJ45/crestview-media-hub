// A few seconds of memory for reads that are the same for everyone for a moment (the rail's
// "Needs you" count, the bell's list). Held per isolate and per database object, so tests with
// their own databases never share it. Any request that is not a GET or HEAD clears it before
// and after (hooks.server.ts), so the person who just changed something sees it at once; other
// isolates catch up when the entry ages out. Rejections are never kept.
const TTL_MS = 20_000;
const MAX_ENTRIES = 200;

interface Entry {
	at: number;
	gen: number;
	value: Promise<unknown>;
}

const stores = new WeakMap<object, Map<string, Entry>>();
let generation = 0;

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
	const hit = store.get(key);
	if (hit && !opts.fresh && hit.gen === generation && now - hit.at < ttl) {
		return hit.value as Promise<T>;
	}
	const value = load();
	const entry: Entry = { at: now, gen: generation, value };
	store.set(key, entry);
	if (store.size > MAX_ENTRIES) {
		for (const [k, e] of store) if (now - e.at >= ttl) store.delete(k);
	}
	value.catch(() => {
		if (store.get(key) === entry) store.delete(key);
	});
	return value;
}
