// The brand kit in D1: documents of kind `brand-list`, one per list (src/lib/brand.ts has the
// lists, the fields and the checks), plus the files shelf (`brand_files`, R2 `brand/<id>/<name>`).
// Readers get `getBrandKit`, the published lists over the code defaults; it never throws.
// Editing has a draft and Publish like the other kinds; items are archived inside the list and
// files are archived, never deleted.
//
// These helpers do not check who is asking: routes call requireCan 'brand.read' / 'brand.edit'.
import {
	BRAND_KIND,
	BRAND_LISTS,
	BRAND_FILE_RE,
	DEFAULT_BRAND_KIT,
	brandList,
	defaultItems,
	readBrandItems,
	readBrandKit,
	type BrandFileOption,
	type BrandItem,
	type BrandKit,
	type BrandListKey
} from '#lib/brand.js';
import { sanitiseFileName } from '#lib/library.js';
import { audit } from './db.js';
import {
	BUILT_IN_NOTE,
	archive,
	unarchive,
	createDocument,
	getBySlug,
	publish,
	restore,
	saveDraft,
	type Doc,
	type DocProblem,
	type DocResult
} from './documents.js';
import { mediaResponse } from './media-serve.js';
import { sniffType } from './library-files.js';
import { stripLocation } from './strip-location.js';

/** What the kit page uses: the published lists over the defaults, in one query. Never throws. */
export async function getBrandKit(db: D1Database): Promise<BrandKit> {
	try {
		const { results } = await db
			.prepare(
				`SELECT slug, published_meta AS meta FROM documents WHERE kind = ? AND status = 'published'`
			)
			.bind(BRAND_KIND)
			.all<{ slug: string; meta: string | null }>();
		const metas: Partial<Record<BrandListKey, unknown>> = {};
		for (const r of results) {
			const def = BRAND_LISTS.find((l) => l.slug === r.slug);
			if (!def || !r.meta) continue;
			try {
				metas[def.key] = JSON.parse(r.meta);
			} catch {
				/* a bad row reads the default */
			}
		}
		return readBrandKit(metas);
	} catch {
		return DEFAULT_BRAND_KIT;
	}
}

export async function getBrandDoc(db: D1Database, key: BrandListKey): Promise<Doc | null> {
	const def = brandList(key);
	return def ? getBySlug(db, BRAND_KIND, def.slug) : null;
}

export function editorItems(key: BrandListKey, doc: Doc | null): BrandItem[] {
	return (doc && readBrandItems(key, doc.meta)) || defaultItems(key);
}

export async function saveBrandList(
	db: D1Database,
	key: BrandListKey,
	items: BrandItem[],
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<DocResult> {
	const def = brandList(key);
	if (!def) return { ok: false, problem: 'not-found' satisfies DocProblem };
	let doc = await getBySlug(db, BRAND_KIND, def.slug);
	if (!doc) {
		const made = await createDocument(
			db,
			{ kind: BRAND_KIND, slug: def.slug, title: def.title, meta: { items: defaultItems(key) } },
			by,
			new Date(),
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(db, doc.id, { title: def.title, meta: { items }, note, expectedUpdatedAt }, by);
}

async function withDoc(
	db: D1Database,
	key: BrandListKey,
	run: (id: string) => Promise<DocResult>
): Promise<DocResult> {
	const doc = await getBrandDoc(db, key);
	if (!doc) return { ok: false, problem: 'not-found' satisfies DocProblem };
	return run(doc.id);
}

export const publishBrandList = (db: D1Database, key: BrandListKey, by: string, note: string) =>
	withDoc(db, key, (id) => publish(db, id, by, note));
export const restoreBrandList = (
	db: D1Database,
	key: BrandListKey,
	revisionId: number,
	by: string
) => withDoc(db, key, (id) => restore(db, id, revisionId, by));
export const archiveBrandList = (db: D1Database, key: BrandListKey, by: string) =>
	withDoc(db, key, (id) => archive(db, id, by));
export const unarchiveBrandList = (db: D1Database, key: BrandListKey, by: string) =>
	withDoc(db, key, (id) => unarchive(db, id, by));

// ---- the files shelf ----

export const BRAND_FILE_LIMITS = { bytes: 20_000_000 };
export const NOT_TAKEN =
	'The brand kit takes PNG, JPG, WebP, SVG, PDF, ZIP, Word, PowerPoint and Excel files.';
export const TOO_BIG = `That file is over ${BRAND_FILE_LIMITS.bytes / 1_000_000} MB. Save a smaller copy.`;

/** The type the bytes say it is, or null. Never the name or the browser's word. */
export async function brandSniff(bytes: Uint8Array, name: string): Promise<string | null> {
	const known = await sniffType(bytes, '');
	if (known) return known;
	const head = new TextDecoder().decode(bytes.slice(0, 600)).trimStart().toLowerCase();
	if (
		/\.svg$/i.test(name) &&
		(head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg')))
	)
		return 'image/svg+xml';
	if (/\.zip$/i.test(name) && bytes[0] === 0x50 && bytes[1] === 0x4b) return 'application/zip';
	return null;
}

export type BrandFile = {
	id: string;
	name: string;
	mime: string;
	bytes: number;
	status: 'active' | 'archived';
	createdAt: string;
};

type FileRow = {
	id: string;
	name: string;
	mime: string;
	bytes: number;
	file_key: string;
	status: 'active' | 'archived';
	created_at: string;
};

const toFile = (r: FileRow): BrandFile => ({
	id: r.id,
	name: r.name,
	mime: r.mime,
	bytes: r.bytes,
	status: r.status,
	createdAt: r.created_at
});

export async function listBrandFiles(
	db: D1Database,
	opts: { archived?: boolean } = {}
): Promise<BrandFile[]> {
	const { results } = await db
		.prepare(
			`SELECT id, name, mime, bytes, file_key, status, created_at FROM brand_files
			 WHERE status = ? ORDER BY created_at DESC LIMIT 300`
		)
		.bind(opts.archived ? 'archived' : 'active')
		.all<FileRow>();
	return results.map(toFile);
}

export const fileOptions = (files: readonly BrandFile[]): BrandFileOption[] =>
	files.map((f) => ({ id: f.id, name: f.name }));

export async function getBrandFile(
	db: D1Database,
	id: string
): Promise<(BrandFile & { key: string }) | null> {
	if (!BRAND_FILE_RE.test(id)) return null;
	const r = await db
		.prepare(
			`SELECT id, name, mime, bytes, file_key, status, created_at FROM brand_files WHERE id = ?`
		)
		.bind(id)
		.first<FileRow>();
	return r ? { ...toFile(r), key: r.file_key } : null;
}

/** `getBrandFile` for many ids in ONE query (the kit page names every file its items point at). */
export async function getBrandFilesMany(
	db: D1Database,
	ids: readonly string[]
): Promise<BrandFile[]> {
	const ok = [...new Set(ids)].filter((id) => BRAND_FILE_RE.test(id));
	if (!ok.length) return [];
	const { results } = await db
		.prepare(
			`SELECT id, name, mime, bytes, file_key, status, created_at FROM brand_files
			 WHERE id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(ok))
		.all<FileRow>();
	return results.map(toFile);
}

export type StoreResult = { ok: true; file: BrandFile } | { ok: false; problem: string };

/** Check, strip location from pictures, store in R2 under a fresh id and record it. */
export async function storeBrandFile(
	db: D1Database,
	bucket: R2Bucket,
	file: Blob & { name?: string },
	by: string,
	now = new Date()
): Promise<StoreResult> {
	if (file.size === 0) return { ok: false, problem: 'That file is empty.' };
	if (file.size > BRAND_FILE_LIMITS.bytes) return { ok: false, problem: TOO_BIG };
	const raw = new Uint8Array(await file.arrayBuffer());
	const type = await brandSniff(raw, file.name ?? '');
	if (!type) return { ok: false, problem: NOT_TAKEN };
	const bytes = stripLocation(type, raw).bytes;
	const id = crypto.randomUUID().replaceAll('-', '');
	const name = sanitiseFileName(file.name ?? '') || 'file';
	const key = `brand/${id}/${name}`;
	await bucket.put(key, bytes, { httpMetadata: { contentType: type } });
	await db
		.prepare(
			`INSERT INTO brand_files (id, name, mime, bytes, file_key, created_at, created_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, name, type, bytes.length, key, now.toISOString(), by)
		.run();
	await audit(db, by, 'brand.file.add', { id, type, bytes: bytes.length });
	return {
		ok: true,
		file: {
			id,
			name,
			mime: type,
			bytes: bytes.length,
			status: 'active',
			createdAt: now.toISOString()
		}
	};
}

/** Archive a file (never deleted; a list that still points at it keeps working). */
export async function archiveBrandFile(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE brand_files SET status = 'archived', archived_at = ? WHERE id = ? AND status = 'active'`
		)
		.bind(now.toISOString(), id)
		.run();
	if (r.meta.changes) await audit(db, by, 'brand.file.archive', { id });
	return r.meta.changes > 0;
}

export async function unarchiveBrandFile(db: D1Database, id: string, by: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE brand_files SET status = 'active', archived_at = NULL WHERE id = ? AND status = 'archived'`
		)
		.bind(id)
		.run();
	if (r.meta.changes) await audit(db, by, 'brand.file.unarchive', { id });
	return r.meta.changes > 0;
}

const INLINE = new Set([
	'image/png',
	'image/jpeg',
	'image/webp',
	'image/svg+xml',
	'application/pdf'
]);

/** Send one brand file to someone the route has already checked. SVG is sandboxed. */
export async function brandFileResponse(
	bucket: R2Bucket,
	f: { key: string; mime: string; name: string },
	opts: { range: string | null; download: boolean }
): Promise<Response | null> {
	const res = await mediaResponse(bucket, f.key, {
		range: opts.range,
		type: f.mime,
		cache: 'private, max-age=300',
		ranged: true
	});
	if (!res) return null;
	res.headers.set('content-type', f.mime);
	res.headers.set(
		'content-disposition',
		`${!opts.download && INLINE.has(f.mime) ? 'inline' : 'attachment'}; filename="${sanitiseFileName(f.name).replace(/"/g, '')}"`
	);
	// An SVG opened on its own can never run script or reach the page's cookies.
	res.headers.set(
		'content-security-policy',
		"default-src 'none'; style-src 'unsafe-inline'; sandbox"
	);
	res.headers.set('x-robots-tag', 'noindex');
	res.headers.set('vary', 'cookie');
	return res;
}
