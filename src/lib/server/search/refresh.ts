// Keeping the index in step (docs/SEARCH.md "Keeping it in step"). Writes to indexed tables
// bump a topic in the same transaction (database triggers, and upsertSnapshot for the rota);
// a source whose topics have moved is rebuilt before the next search reads it, so a search
// never sees a row older than the last write. A source that fails to rebuild loses its rows
// until it works again: stale rows could show something its audience has since lost.
import { INDEXERS, type Indexer } from './indexers.js';
import { replaceStatements } from './units.js';

/** Bump when an indexer's rows change shape or visibility, so a deploy rebuilds them all. */
export const INDEX_VERSION = '11';

export interface RefreshResult {
	rebuilt: string[];
	failed: string[];
}

async function signatures(db: D1Database, indexers: Indexer[], today: string) {
	// A source's own stamp is read beside the counters, not after them.
	const stamps = indexers.map((ix) =>
		ix.stamp ? ix.stamp(db).catch(() => 'broken') : Promise.resolve('')
	);
	const [changes, built] = await Promise.all([
		db.prepare(`SELECT topic, version FROM search_changes`).all<{
			topic: string;
			version: number;
		}>(),
		db.prepare(`SELECT source, signature FROM search_built`).all<{
			source: string;
			signature: string;
		}>()
	]);
	const version = new Map(changes.results.map((r) => [r.topic, r.version]));
	const was = new Map(built.results.map((r) => [r.source, r.signature]));
	return Promise.all(
		indexers.map(async (ix, i) => {
			const signature = [
				INDEX_VERSION,
				await stamps[i],
				ix.daily ? today : '',
				...ix.topics.map((t) => version.get(t) ?? 0)
			].join('|');
			return { ix, signature, stale: was.get(ix.source) !== signature };
		})
	);
}

export async function refreshIndex(
	db: D1Database,
	opts: { today: string; force?: boolean; indexers?: Indexer[]; now?: Date } = { today: '' }
): Promise<RefreshResult> {
	const out: RefreshResult = { rebuilt: [], failed: [] };
	const all = await signatures(db, opts.indexers ?? INDEXERS, opts.today);
	for (const { ix, signature, stale } of all) {
		if (!stale && !opts.force) continue;
		try {
			const units = await ix.build(db, { today: opts.today });
			const stmts = await replaceStatements(db, ix.source, units);
			await db.batch([
				...stmts,
				db
					.prepare(
						`INSERT INTO search_built (source, signature, units, built_at) VALUES (?1, ?2, ?3, ?4)
						 ON CONFLICT (source) DO UPDATE SET signature = ?2, units = ?3, built_at = ?4`
					)
					.bind(ix.source, signature, units.length, (opts.now ?? new Date()).toISOString())
			]);
			out.rebuilt.push(ix.source);
		} catch (e) {
			console.error(`search index "${ix.source}" failed`, e);
			out.failed.push(ix.source);
			await db.batch([
				db.prepare(`DELETE FROM search_units WHERE source = ?1`).bind(ix.source),
				db.prepare(`DELETE FROM search_vocab WHERE source = ?1`).bind(ix.source),
				db.prepare(`DELETE FROM search_built WHERE source = ?1`).bind(ix.source)
			]);
		}
	}
	return out;
}

/** "Reindex everything" (Setup, and deploy day): every source, from scratch. */
export async function reindexAll(db: D1Database, today: string): Promise<RefreshResult> {
	const ours = JSON.stringify(INDEXERS.map((i) => i.source));
	await db.batch([
		db
			.prepare(`DELETE FROM search_units WHERE source IN (SELECT value FROM json_each(?1))`)
			.bind(ours),
		db
			.prepare(`DELETE FROM search_vocab WHERE source IN (SELECT value FROM json_each(?1))`)
			.bind(ours),
		db.prepare(`DELETE FROM search_built`),
		// Rebuild the full-text table from the rows that are left (other features' units).
		db.prepare(`INSERT INTO search_fts (search_fts) VALUES ('rebuild')`)
	]);
	return refreshIndex(db, { today, force: true });
}

export interface IndexStatus {
	units: number;
	builtAt: string | null;
}

export async function indexStatus(db: D1Database): Promise<IndexStatus> {
	const r = await db
		.prepare(
			`SELECT (SELECT COUNT(*) FROM search_units) AS units, (SELECT MAX(built_at) FROM search_built) AS builtAt`
		)
		.first<IndexStatus>();
	return r ?? { units: 0, builtAt: null };
}
