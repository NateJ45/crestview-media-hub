// Page copies that survive closing the app (2026-12-11, docs/REFERENCE.md "Instant revisits"):
// the tab's page copies (src/lib/instant.ts) are also kept in IndexedDB, so after a phone drops
// the app from memory the first taps still draw at once. One person's copies at most: each
// record carries the opaque owner mark (x-cv-who), and instant.ts only uses them once a response
// has confirmed the same person; another person, a sign-out or any write empties the store, and
// a shared computer never writes to it. A copy is only for the build that wrote it (2026-12-19): a
// page drawn from another build's data can lack what it needs and open on the error page.

export interface KeptCopy {
	key: string;
	owner: string;
	entries: { body: string; status: number; type: string; at: number; mask: string }[];
}

/** A copy as it is stored, with the build that wrote it. */
export type StoredCopy = KeptCopy & { build?: string };

export interface CopyStore {
	load(): Promise<KeptCopy[]>;
	save(copy: KeptCopy): void;
	wipe(): void;
}

const DB_NAME = 'cv-copies';
const STORE = 'copies';
/** Copies older than this are dropped when the app starts. */
export const KEPT_MAX_MS = 12 * 60 * 60_000;
/** At most this many pages and this many characters are kept. */
export const KEPT_MAX_PAGES = 40;
export const KEPT_MAX_CHARS = 3_000_000;

function open(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open(DB_NAME, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

/** The newest copies that fit the limits, oldest dropped first. */
export function trimKept(copies: KeptCopy[], now: number): { keep: KeptCopy[]; drop: string[] } {
	const fresh = copies
		.map((c) => ({ ...c, entries: c.entries.filter((e) => now - e.at < KEPT_MAX_MS) }))
		.filter((c) => c.entries.length);
	const newest = (c: KeptCopy) => Math.max(...c.entries.map((e) => e.at));
	fresh.sort((a, b) => newest(b) - newest(a));
	const keep: KeptCopy[] = [];
	let chars = 0;
	for (const c of fresh) {
		const size = c.entries.reduce((n, e) => n + e.body.length, 0);
		if (keep.length >= KEPT_MAX_PAGES || chars + size > KEPT_MAX_CHARS) continue;
		keep.push(c);
		chars += size;
	}
	const kept = new Set(keep.map((c) => c.key));
	return { keep, drop: copies.map((c) => c.key).filter((k) => !kept.has(k)) };
}

/** This build's copies, and the keys of every other build's (or of none), which are dropped. */
export function ofBuild(
	copies: StoredCopy[],
	build: string
): { mine: KeptCopy[]; other: string[] } {
	return {
		mine: copies.filter((c) => c.build === build),
		other: copies.filter((c) => c.build !== build).map((c) => c.key)
	};
}

/** The browser's store, or null where IndexedDB is missing (private windows on some phones). */
export function browserCopyStore(build: string, now: () => number = Date.now): CopyStore | null {
	if (typeof indexedDB === 'undefined') return null;
	let db: Promise<IDBDatabase> | null = null;
	const get = () => (db ??= open());
	const run = (mode: IDBTransactionMode, fn: (s: IDBObjectStore) => void) =>
		get()
			.then((d) => {
				const tx = d.transaction(STORE, mode);
				fn(tx.objectStore(STORE));
				return new Promise<void>((res) => {
					tx.oncomplete = () => res();
					tx.onerror = () => res();
					tx.onabort = () => res();
				});
			})
			.catch(() => {});
	return {
		async load() {
			try {
				const d = await get();
				const all = await new Promise<StoredCopy[]>((res) => {
					const req = d.transaction(STORE, 'readonly').objectStore(STORE).getAll();
					req.onsuccess = () => res((req.result as StoredCopy[]) ?? []);
					req.onerror = () => res([]);
				});
				const { mine, other } = ofBuild(all, build);
				const { keep, drop: old } = trimKept(mine, now());
				const drop = [...other, ...old];
				if (drop.length) void run('readwrite', (s) => drop.forEach((k) => s.delete(k)));
				return keep;
			} catch {
				return [];
			}
		},
		save(copy) {
			void run('readwrite', (s) => s.put({ ...copy, build } satisfies StoredCopy));
		},
		wipe() {
			void run('readwrite', (s) => s.clear());
		}
	};
}
