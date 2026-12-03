// "Last edited by" and "Unpublished changes" for the All content list (/admin/content). One
// query per source (documents, wiki, media, gear), only for the rows the reader may edit.
// Never throws: a source that fails simply has no status. Names are the editors' Roster
// names (as on every other admin list); nothing here reads people data.
import type { ContentItem } from '#lib/content-registry.js';
import { docState, type DocStateKey } from '#lib/editor/doc-state.js';
import { pendingSchedules } from '#lib/server/page-schedule.js';

export interface ContentStatus {
	/** Who last changed anything of this kind, and when (ISO). Null when nothing is stored. */
	by: string | null;
	at: string | null;
	/** Some published document of this kind has a working copy that differs from the live one. */
	unpublished: boolean;
	/** The worded state, from the same `docState` rules as the editors' bar; null for a
	 *  thing with nothing stored here (built-in words, or a list the status cannot see). */
	state: DocStateKey | null;
	/** A public page of this kind has a plan to go live (Publish later). */
	scheduled: boolean;
}

const EMPTY: ContentStatus = {
	by: null,
	at: null,
	unpublished: false,
	state: null,
	scheduled: false
};

/**
 * What a kind of document says as one word. Mixed kinds (many documents of one kind) lead with
 * whatever is waiting: any published copy with changes, or a draft beside a published one, is
 * "live-changes"; drafts only is "draft"; published and untouched is "live".
 */
export function kindState(published: number, drafts: number, changed: boolean): DocStateKey | null {
	if (published + drafts === 0) return null;
	const doc =
		published === 0
			? { status: 'draft' as const, hasChanges: false }
			: { status: 'published' as const, hasChanges: changed || drafts > 0 };
	return docState({ doc, dirty: false }).key;
}

interface DocRow {
	kind: string;
	by: string;
	at: string;
	changed: number;
	published: number;
	drafts: number;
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
				        MAX(CASE WHEN ${CHANGED} THEN 1 ELSE 0 END) AS changed,
				        SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published,
				        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS drafts
				 FROM documents
				 WHERE status != 'archived' AND kind IN (${kinds.map(() => '?').join(', ')})
				 GROUP BY kind`
			)
			.bind(...kinds)
			.all<DocRow>();
		for (const r of results)
			out.set(r.kind, {
				by: r.by,
				at: r.at,
				unpublished: r.changed === 1,
				state: kindState(r.published, r.drafts, r.changed === 1),
				scheduled: false
			});
	} catch {
		// No status for these rows.
	}
	return out;
}

async function lastEdit(db: D1Database, sql: string): Promise<ContentStatus> {
	try {
		const r = await db.prepare(sql).first<LastRow>();
		return r ? { ...EMPTY, by: r.by, at: r.at } : EMPTY;
	} catch {
		return EMPTY;
	}
}

async function plannedCount(db: D1Database): Promise<number> {
	try {
		return (await pendingSchedules(db)).size;
	} catch {
		return 0;
	}
}

/** A plan to publish a page puts "Scheduled" on the Pages row; nothing else changes. */
const scheduledFor = (s: ContentStatus, planned: boolean): ContentStatus =>
	planned ? { ...s, scheduled: true } : s;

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
	const [docs, wiki, media, gear, plans] = await Promise.all([
		documentStatus(db, kinds),
		has('wiki')
			? lastEdit(
					db,
					// A saved draft counts as an edit (guides keep drafts beside the live copy).
					`SELECT COALESCE(draft_by, updated_by) AS by, COALESCE(draft_at, updated_at) AS at FROM wiki_pages
					 WHERE archived_at IS NULL ORDER BY COALESCE(draft_at, updated_at) DESC LIMIT 1`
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
			: EMPTY,
		kinds.includes('page') ? plannedCount(db) : 0
	]);
	const out: Record<string, ContentStatus> = {};
	for (const i of items) {
		const s = i.status;
		out[i.id] = !s
			? EMPTY
			: s.from === 'documents'
				? scheduledFor(docs.get(s.kind) ?? EMPTY, s.kind === 'page' && plans > 0)
				: s.from === 'wiki'
					? wiki
					: s.from === 'media'
						? media
						: gear;
	}
	return out;
}
