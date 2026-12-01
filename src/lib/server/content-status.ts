// "Last edited by" and "Unpublished changes" for the All content list (/admin/content). One
// query per source (documents, wiki, media, gear), only for the rows the reader may edit.
// Never throws: a source that fails simply has no status. Names are the editors' Roster
// names (as on every other admin list); nothing here reads people data.
import type { ContentItem } from '#lib/content-registry.js';

export interface ContentStatus {
	/** Who last changed anything of this kind, and when (ISO). Null when nothing is stored. */
	by: string | null;
	at: string | null;
	/** Some published document of this kind has a working copy that differs from the live one. */
	unpublished: boolean;
}

const EMPTY: ContentStatus = { by: null, at: null, unpublished: false };

interface DocRow {
	kind: string;
	by: string;
	at: string;
	changed: number;
}
interface LastRow {
	by: string;
	at: string;
}

/** Same test as `hasChanges` in documents.ts, done in SQL so no body is read. */
const CHANGED = `status = 'published' AND (title IS NOT published_title OR body IS NOT published_body OR meta IS NOT published_meta)`;

async function documentStatus(
	db: D1Database,
	kinds: string[]
): Promise<Map<string, ContentStatus>> {
	const out = new Map<string, ContentStatus>();
	if (kinds.length === 0) return out;
	try {
		// SQLite gives the other columns of the row that holds MAX(updated_at).
		const { results } = await db
			.prepare(
				`SELECT kind, updated_by AS by, MAX(updated_at) AS at,
				        MAX(CASE WHEN ${CHANGED} THEN 1 ELSE 0 END) AS changed
				 FROM documents
				 WHERE status != 'archived' AND kind IN (${kinds.map(() => '?').join(', ')})
				 GROUP BY kind`
			)
			.bind(...kinds)
			.all<DocRow>();
		for (const r of results) out.set(r.kind, { by: r.by, at: r.at, unpublished: r.changed === 1 });
	} catch {
		// No status for these rows.
	}
	return out;
}

async function lastEdit(db: D1Database, sql: string): Promise<ContentStatus> {
	try {
		const r = await db.prepare(sql).first<LastRow>();
		return r ? { by: r.by, at: r.at, unpublished: false } : EMPTY;
	} catch {
		return EMPTY;
	}
}

/**
 * The status of each given item, keyed by its id. Pass only the items the reader may edit:
 * a row that is not asked for is never queried.
 */
export async function loadContentStatus(
	db: D1Database,
	items: readonly ContentItem[]
): Promise<Record<string, ContentStatus>> {
	const has = (from: 'wiki' | 'media' | 'gear') => items.some((i) => i.status?.from === from);
	const kinds = [
		...new Set(items.flatMap((i) => (i.status?.from === 'documents' ? [i.status.kind] : [])))
	];
	const [docs, wiki, media, gear] = await Promise.all([
		documentStatus(db, kinds),
		has('wiki')
			? lastEdit(
					db,
					`SELECT updated_by AS by, updated_at AS at FROM wiki_pages
					 WHERE archived_at IS NULL ORDER BY updated_at DESC LIMIT 1`
				)
			: EMPTY,
		has('media')
			? lastEdit(
					db,
					`SELECT updated_by AS by, updated_at AS at FROM media
					 WHERE status = 'active' ORDER BY updated_at DESC LIMIT 1`
				)
			: EMPTY,
		has('gear')
			? lastEdit(
					db,
					`SELECT updated_by AS by, updated_at AS at FROM gear
					 WHERE archived_at IS NULL ORDER BY updated_at DESC LIMIT 1`
				)
			: EMPTY
	]);
	const out: Record<string, ContentStatus> = {};
	for (const i of items) {
		const s = i.status;
		out[i.id] = !s
			? EMPTY
			: s.from === 'documents'
				? (docs.get(s.kind) ?? EMPTY)
				: s.from === 'wiki'
					? wiki
					: s.from === 'media'
						? media
						: gear;
	}
	return out;
}
