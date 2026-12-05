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
	const { results } = await db
		.prepare(
			`SELECT u.uid AS uid, v.vec AS vec FROM search_vectors v
			 JOIN search_units u ON u.uid = v.uid AND u.hash = v.hash
			 WHERE v.model = ?1 AND ${SENT} AND ${visibleUnit('u')}`
		)
		.bind(embedder.model, scope.caps, scope.auds, scope.owner, scope.today)
		.all<{ uid: string; vec: string }>();
	const min = opts.min ?? 0.55;
	return new Map(
		results
			.map((r) => [r.uid, cosine(q, unpack(r.vec))] as const)
			.filter(([, sim]) => sim >= min)
			.sort((a, b) => b[1] - a[1])
			.slice(0, opts.limit ?? 10)
	);
}
