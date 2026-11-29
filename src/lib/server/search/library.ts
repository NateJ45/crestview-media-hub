// The document library's rows in the search index (docs/SEARCH.md "The document library").
// Written against branch claude/doc-library (migration 0041, table library_items) without
// touching its files: until that table exists here, this indexes nothing. One unit per
// document, and one per page of its text, each opening at that page. Coordinator-only
// documents carry `library.manage`, so SQL keeps them from everyone else; the capabilities
// themselves arrive with that branch (an unknown capability is seen by nobody).
import type { Capability } from '#lib/capabilities.js';
import type { UnitStatus } from '#lib/search/kinds.js';
import { queueRead, type Fetcher } from './ai/ocr.js';
import type { Indexer } from './indexers.js';
import type { SearchUnit } from './units.js';

export const LIBRARY_READ = 'library.read' as Capability;
export const LIBRARY_MANAGE = 'library.manage' as Capability;

interface Row {
	id: string;
	title: string;
	kind: string;
	room: string;
	jobs: string;
	dated: string;
	summary: string;
	body: string;
	model: string;
	status: string;
	visibility: string;
	file_key: string;
	file_name: string;
	file_type: string;
}

const exists = async (db: D1Database) =>
	!!(await db
		.prepare(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'library_items'`)
		.first());

const capOf = (visibility: string) => (visibility === 'team' ? LIBRARY_READ : LIBRARY_MANAGE);

const jobsIn = (json: string): string[] => {
	try {
		const v = JSON.parse(json);
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
};

/** One document's units. Pages are split by a form feed, as the library stores them. */
export function documentUnits(r: Row): SearchUnit[] {
	const pages = r.body.split('\f');
	const common = {
		kind: 'document' as const,
		ref: `document:${r.id}`,
		title: r.title,
		cap: capOf(r.visibility),
		room: r.room,
		jobs: jobsIn(r.jobs),
		status: r.status as UnitStatus,
		date: r.dated
	};
	const about = `${r.summary} ${r.model}`;
	const first: SearchUnit = {
		...common,
		uid: `document:${r.id}`,
		seq: 0,
		body: pages.length > 1 ? about : `${about} ${r.body}`,
		keywords: `${r.kind} ${r.model} ${r.file_name}`,
		href: `/wiki/library/${r.id}`
	};
	if (pages.length < 2) return [first];
	return [
		first,
		...pages.flatMap((text, i) =>
			text.trim()
				? [
						{
							...common,
							uid: `document:${r.id}:p${i + 1}`,
							seq: i + 1,
							heading: `Page ${i + 1}`,
							body: text,
							page: i + 1,
							href: `/wiki/library/${r.id}?page=${i + 1}`
						}
					]
				: []
		)
	];
}

async function liveRows(db: D1Database): Promise<Row[]> {
	const { results } = await db
		.prepare(
			`SELECT id, title, kind, room, jobs, dated, summary, body, model, status, visibility,
				file_key, file_name, file_type
			 FROM library_items WHERE archived_at IS NULL`
		)
		.all<Row>();
	return results;
}

export const library: Indexer = {
	source: 'library',
	topics: [],
	// No trigger of ours can live on a table this branch does not have, so ask the table.
	async stamp(db) {
		if (!(await exists(db))) return 'none';
		const r = await db
			.prepare(
				`SELECT COUNT(*) || '/' || COALESCE(MAX(updated_at), '') || '/' ||
					COUNT(archived_at) || '/' || COALESCE(MAX(archived_at), '') AS s FROM library_items`
			)
			.first<{ s: string }>();
		return r?.s ?? '';
	},
	async build(db) {
		return (await exists(db)) ? (await liveRows(db)).flatMap(documentUnits) : [];
	}
};

/** Each live document as it is now, for text read from its file (the reads indexer). */
export async function libraryNow(db: D1Database) {
	const rows = (await exists(db)) ? await liveRows(db) : [];
	return new Map(
		rows.map((r) => [
			r.id,
			{ title: r.title, href: `/wiki/library/${r.id}`, cap: capOf(r.visibility) }
		])
	);
}

/** With reading-from-pictures on: queue the documents that have a file and no text. */
export async function queueLibraryScans(db: D1Database): Promise<number> {
	if (!(await exists(db))) return 0;
	await db
		.prepare(
			`UPDATE search_reads SET state = 'dropped', text = '' WHERE source = 'library'
			 AND state IN ('queued', 'read', 'failed') AND ref IN (SELECT id FROM library_items
				WHERE trim(body) <> '' OR archived_at IS NOT NULL)`
		)
		.run();
	let n = 0;
	for (const r of await liveRows(db)) {
		const scan = r.file_type.startsWith('image/') || r.file_type === 'application/pdf';
		if (r.body.trim() || !r.file_key || !scan) continue;
		await queueRead(db, {
			id: `library:${r.id}`,
			source: 'library',
			ref: r.id,
			title: r.title,
			href: `/wiki/library/${r.id}`,
			cap: capOf(r.visibility)
		});
		n++;
	}
	return n;
}

export const libraryFetcher =
	(db: D1Database, files: R2Bucket): Fetcher =>
	async ({ ref }) => {
		const r = await db
			.prepare(`SELECT file_key, file_type FROM library_items WHERE id = ?1`)
			.bind(ref)
			.first<{ file_key: string; file_type: string }>();
		const object = r?.file_key ? await files.get(r.file_key) : null;
		return object
			? { bytes: new Uint8Array(await object.arrayBuffer()), mime: r!.file_type }
			: null;
	};
