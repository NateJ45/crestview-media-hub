// Reading the words out of pictures and scans: a queue (search_reads) worked a few at a time
// by the 5-minute pull, only while an admin has the feature on. What a model read is searched
// but marked "may contain mistakes" until a person confirms or corrects it on /admin/search.
// Sources: guide pictures here; the document library queues its scans with `queueRead`.
import { audit } from '../../db.js';
import type { Reader } from './provider.js';

export interface ReadItem {
	/** `<source>:<ref>`: unique per file. */
	id: string;
	source: string;
	ref: string;
	title: string;
	/** Where a search result goes. */
	href: string;
	/** The capability needed to see the text. */
	cap: string;
}

export async function queueRead(db: D1Database, item: ReadItem, now = new Date()) {
	await db
		.prepare(
			`INSERT OR IGNORE INTO search_reads (id, source, ref, title, href, cap, updated_at)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`
		)
		.bind(item.id, item.source, item.ref, item.title, item.href, item.cap, now.toISOString())
		.run();
}

/** Queue every guide picture that is used on a live guide and not queued yet. */
export async function queueGuidePictures(db: D1Database, now = new Date()): Promise<number> {
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO search_reads (id, source, ref, title, href, cap, updated_at)
			 SELECT 'wiki:' || a.id, 'wiki', a.id, 'Picture in ' || p.title, '/wiki/' || p.slug,
				'guides.read', ?1
			 FROM wiki_assets a JOIN wiki_pages p
				ON p.archived_at IS NULL AND p.unpublished = 0 AND p.area <> 'course' AND instr(p.body, a.id) > 0
			 GROUP BY a.id`
		)
		.bind(now.toISOString())
		.run();
	return r.meta.changes;
}

export type Fetcher = (item: {
	source: string;
	ref: string;
}) => Promise<{ bytes: Uint8Array; mime: string } | null>;

export const wikiFetcher =
	(db: D1Database): Fetcher =>
	async ({ source, ref }) => {
		if (source !== 'wiki') return null;
		const a = await db
			.prepare(`SELECT mime, bytes FROM wiki_assets WHERE id = ?1`)
			.bind(ref)
			.first<{ mime: string; bytes: ArrayBuffer | number[] | Uint8Array }>();
		if (!a) return null;
		return { mime: a.mime, bytes: new Uint8Array(a.bytes as ArrayBuffer) };
	};

export async function runReads(
	db: D1Database,
	reader: Reader,
	fetchFile: Fetcher,
	limit = 3,
	now = new Date()
): Promise<{ read: number; failed: number }> {
	const { results } = await db
		.prepare(
			`SELECT id, source, ref FROM search_reads WHERE state = 'queued' AND tries < 3
			 ORDER BY updated_at LIMIT ?1`
		)
		.bind(limit)
		.all<{ id: string; source: string; ref: string }>();
	const out = { read: 0, failed: 0 };
	for (const item of results) {
		try {
			const file = await fetchFile(item);
			if (!file) throw new Error('no file');
			const text = (await reader.read(file.bytes, file.mime)).slice(0, 4000);
			await db
				.prepare(`UPDATE search_reads SET state = 'read', text = ?2, updated_at = ?3 WHERE id = ?1`)
				.bind(item.id, text, now.toISOString())
				.run();
			out.read++;
		} catch (e) {
			console.error('reading a picture failed', (e as Error).message);
			await db
				.prepare(
					`UPDATE search_reads SET tries = tries + 1, updated_at = ?2,
					 state = CASE WHEN tries >= 2 THEN 'failed' ELSE 'queued' END WHERE id = ?1`
				)
				.bind(item.id, now.toISOString())
				.run();
			out.failed++;
		}
	}
	return out;
}

export interface ReadRow {
	id: string;
	title: string;
	href: string;
	state: 'read' | 'failed';
	text: string;
}

export async function unconfirmedReads(db: D1Database, limit = 20): Promise<ReadRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, title, href, state, text FROM search_reads
			 WHERE state IN ('read', 'failed') ORDER BY updated_at DESC LIMIT ?1`
		)
		.bind(limit)
		.all<ReadRow>();
	return results;
}

/** A person checked it (and may have corrected it), or said to drop it. */
export async function settleRead(
	db: D1Database,
	input: { id: string; text: string; keep: boolean },
	by: string,
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`UPDATE search_reads SET state = ?2, text = ?3, confirmed_by = ?4, updated_at = ?5 WHERE id = ?1`
		)
		.bind(
			input.id,
			input.keep ? 'confirmed' : 'dropped',
			input.keep ? input.text.slice(0, 4000) : '',
			by,
			now.toISOString()
		)
		.run();
	await audit(db, by, 'search-read', { id: input.id, keep: input.keep });
}
