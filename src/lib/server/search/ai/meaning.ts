// Meaning-based search: a vector per index row, compared in the Worker (a few thousand rows
// of 384 numbers, so no separate vector database), and only rows the viewer may see. Rows
// about a person or a Sunday are never sent to a model.
import type { Embedder } from './provider.js';
import { visibleUnit, type Scope } from '../viewer.js';

/** Never sent to a model: they are about named people. */
export const NOT_SENT = ['person', 'sunday', 'fault', 'chat'];
const SENT = `u.kind NOT IN (${NOT_SENT.map((k) => `'${k}'`).join(', ')})`;

/** Unit vector, one signed byte per number, as base64. */
export function pack(v: number[]): string {
	const len = Math.hypot(...v) || 1;
	const bytes = new Int8Array(v.map((x) => Math.round((x / len) * 127)));
	return btoa(String.fromCharCode(...new Uint8Array(bytes.buffer)));
}

export function unpack(s: string): Int8Array {
	const raw = atob(s);
	const out = new Int8Array(raw.length);
	for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
	return out;
}

export function cosine(a: Int8Array, b: Int8Array): number {
	let dot = 0;
	let aa = 0;
	let bb = 0;
	for (let i = 0; i < a.length; i++) {
		dot += a[i] * b[i];
		aa += a[i] * a[i];
		bb += b[i] * b[i];
	}
	return dot / (Math.sqrt(aa * bb) || 1);
}

const textOf = (r: { title: string; heading: string; body: string }) =>
	`${r.title}. ${r.heading}. ${r.body}`.slice(0, 1500);

/** Give a vector to rows that have none or have changed. A few at a time, from the pull. */
export async function embedPending(db: D1Database, embedder: Embedder, limit = 100) {
	const { results } = await db
		.prepare(
			`SELECT u.uid, u.hash, u.title, u.heading, u.body FROM search_units u
			 LEFT JOIN search_vectors v ON v.uid = u.uid AND v.hash = u.hash AND v.model = ?1
			 WHERE v.uid IS NULL AND ${SENT} LIMIT ?2`
		)
		.bind(embedder.model, limit)
		.all<{ uid: string; hash: string; title: string; heading: string; body: string }>();
	for (let i = 0; i < results.length; i += 50) {
		const batch = results.slice(i, i + 50);
		const vectors = await embedder.embed(batch.map(textOf));
		await db.batch(
			batch.map((r, j) =>
				db
					.prepare(
						`INSERT OR REPLACE INTO search_vectors (uid, hash, model, vec) VALUES (?1, ?2, ?3, ?4)`
					)
					.bind(r.uid, r.hash, embedder.model, pack(vectors[j]))
			)
		);
	}
	await db
		.prepare(`DELETE FROM search_vectors WHERE uid NOT IN (SELECT uid FROM search_units)`)
		.run();
	return results.length;
}

/** The `search_built` row that says the vectors match the rest of that table. */
const DONE = 'vectors';

/**
 * The pull's way in: `embedPending` compares every row of the index, so it runs only when a source
 * has been rebuilt since the last time it found nothing left to do (docs/PERFORMANCE.md "Full pass,
 * 2026-12-19"). "Reindex everything" empties `search_built`, this row with it.
 */
export async function embedChanged(db: D1Database, embedder: Embedder, limit = 100) {
	const { results } = await db
		.prepare(`SELECT source, signature, built_at FROM search_built ORDER BY source`)
		.all<{ source: string; signature: string; built_at: string }>();
	const signature = await digest(
		[
			embedder.model,
			...results.filter((r) => r.source !== DONE).map((r) => Object.values(r).join('|'))
		].join('\n')
	);
	const done = results.find((r) => r.source === DONE);
	if (done?.signature === signature) return 0;
	const n = await embedPending(db, embedder, limit);
	// A full batch may have left more: look again next time.
	if (n < limit)
		await db
			.prepare(
				`INSERT INTO search_built (source, signature, units, built_at) VALUES (?1, ?2, 0, ?3)
				 ON CONFLICT (source) DO UPDATE SET signature = ?2, built_at = ?3`
			)
			// The time of the newest real rebuild, so "last built" on the upkeep page is unchanged.
			.bind(
				DONE,
				signature,
				results
					.filter((r) => r.source !== DONE)
					.map((r) => r.built_at)
					.sort()
					.at(-1) ?? ''
			)
			.run();
	return n;
}

const digest = async (s: string) =>
	[...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))]
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');

/** How long the decoded vectors are kept in the Worker. The pull re-embeds every few minutes. */
export const VECTOR_TTL_MS = 5 * 60_000;
/** Closest rows kept before the visibility check, so a search checks a bounded number of rows. */
export const CANDIDATES = 200;

type Kept = { at: number; model: string; rows: { uid: string; hash: string; vec: Int8Array }[] };
const kept = new WeakMap<object, Kept>();

/** Every vector for a model, read from D1 at most once per TTL per Worker, not once per search. */
async function vectorsFor(db: D1Database, model: string, now = Date.now()) {
	const hit = kept.get(db);
	if (hit && hit.model === model && now - hit.at < VECTOR_TTL_MS) return hit.rows;
	const { results } = await db
		.prepare(
			`SELECT u.uid AS uid, u.hash AS hash, v.vec AS vec FROM search_vectors v
			 JOIN search_units u ON u.uid = v.uid AND u.hash = v.hash
			 WHERE v.model = ?1 AND ${SENT}`
		)
		.bind(model)
		.all<{ uid: string; hash: string; vec: string }>();
	const rows = results.map((r) => ({ uid: r.uid, hash: r.hash, vec: unpack(r.vec) }));
	kept.set(db, { at: now, model, rows });
	return rows;
}

/** Forget the kept vectors (tests, and after a rebuild that must show at once). */
export function dropKeptVectors(db: D1Database) {
	kept.delete(db);
}

/** The visible rows closest in meaning to the question: uid to similarity. */
export async function nearest(
	db: D1Database,
	scope: Scope,
	embedder: Embedder,
	query: string,
	opts: { limit?: number; min?: number } = {}
): Promise<Map<string, number>> {
	const [vector] = await embedder.embed([query]);
	const q = unpack(pack(vector));
	const min = opts.min ?? 0.55;
	// Compare in memory, keep the closest few, then ask D1 which of those the viewer may see.
	const close = (await vectorsFor(db, embedder.model))
		.map((r) => [r, cosine(q, r.vec)] as const)
		.filter(([, sim]) => sim >= min)
		.sort((a, b) => b[1] - a[1])
		.slice(0, CANDIDATES);
	if (!close.length) return new Map();
	const sims = new Map(close.map(([r, sim]) => [r.uid, sim]));
	const { results } = await db
		.prepare(
			`SELECT u.uid AS uid FROM search_units u
			 WHERE ?1 = ?1 AND u.uid IN (SELECT value FROM json_each(?6)) AND ${SENT} AND ${visibleUnit('u')}`
		)
		.bind(
			embedder.model,
			scope.caps,
			scope.auds,
			scope.owner,
			scope.today,
			JSON.stringify(close.map(([r]) => r.uid))
		)
		.all<{ uid: string }>();
	return new Map(
		results
			.map((r) => [r.uid, sims.get(r.uid) ?? 0] as const)
			.sort((a, b) => b[1] - a[1])
			.slice(0, opts.limit ?? 10)
	);
}
