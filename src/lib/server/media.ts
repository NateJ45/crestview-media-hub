// The media library (tables media + media_revisions, migrations/0014; files in R2, binding MEDIA).
// /admin/media lists, searches and edits pictures; public pages use only pictures with a photo
// release on file (`isPublicReady`). Archive, never delete: an archived picture keeps its files
// and revisions and can come back.
//
// The browser shrinks every picture to the web sizes before upload (MediaUpload.svelte), so the
// app never stores an original. These helpers do not check who is asking: every route calls
// requireCan(locals, 'media.upload', url) first and passes the person's rota name as `by`.
import { imageSize } from '#lib/editor/image-size.js';

export const MEDIA_LIMITS = {
	alt: 300,
	caption: 400,
	credit: 120,
	name: 200,
	releaseBy: 80,
	/** One web-size file, after the browser has shrunk it. */
	fileBytes: 3_000_000,
	/** The widths the browser makes (never wider than the picture itself). */
	widths: [1200, 2400] as const
};

export const MEDIA_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type MediaMime = (typeof MEDIA_MIMES)[number];

export type MediaStatus = 'active' | 'archived';
export type Crop = { x: number; y: number; w: number; h: number };

export interface Media {
	id: string;
	status: MediaStatus;
	name: string;
	alt: string;
	caption: string;
	credit: string;
	mime: MediaMime;
	width: number;
	height: number;
	/** The widths stored in R2, smallest first. */
	sizes: number[];
	bytes: number;
	focalX: number;
	focalY: number;
	crop: Crop | null;
	releaseOnFile: boolean;
	releaseBy: string;
	releaseAt: string | null;
	createdAt: string;
	createdBy: string;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
	archivedBy: string | null;
}

/** The fields an editor changes (and a revision keeps). */
export interface MediaFields {
	alt: string;
	caption: string;
	credit: string;
	focalX: number;
	focalY: number;
	crop: Crop | null;
	releaseOnFile: boolean;
	releaseBy: string;
}

export interface MediaRevision {
	id: number;
	mediaId: string;
	action: 'create' | 'save' | 'archive' | 'unarchive' | 'restore';
	data: MediaFields;
	editedBy: string;
	editedAt: string;
}

type Row = {
	id: string;
	status: MediaStatus;
	name: string;
	alt: string;
	caption: string;
	credit: string;
	mime: string;
	width: number;
	height: number;
	sizes: string;
	bytes: number;
	focal_x: number;
	focal_y: number;
	crop: string | null;
	release_on_file: number;
	release_by: string;
	release_at: string | null;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
	archived_by: string | null;
};

const who = (by: string) => by.trim().slice(0, 80) || 'Unknown';
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0.5);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

function parseJson<T>(s: string | null, fallback: T): T {
	if (!s) return fallback;
	try {
		return JSON.parse(s) as T;
	} catch {
		return fallback;
	}
}

function toMedia(r: Row): Media {
	return {
		id: r.id,
		status: r.status,
		name: r.name,
		alt: r.alt,
		caption: r.caption,
		credit: r.credit,
		mime: (MEDIA_MIMES as readonly string[]).includes(r.mime)
			? (r.mime as MediaMime)
			: 'image/jpeg',
		width: r.width,
		height: r.height,
		sizes: parseJson<number[]>(r.sizes, []).filter((n) => Number.isInteger(n)),
		bytes: r.bytes,
		focalX: r.focal_x,
		focalY: r.focal_y,
		crop: normCrop(parseJson<Crop | null>(r.crop, null)),
		releaseOnFile: r.release_on_file === 1,
		releaseBy: r.release_by,
		releaseAt: r.release_at,
		createdAt: r.created_at,
		createdBy: r.created_by,
		updatedAt: r.updated_at,
		updatedBy: r.updated_by,
		archivedAt: r.archived_at,
		archivedBy: r.archived_by
	};
}

function normCrop(c: unknown): Crop | null {
	if (!c || typeof c !== 'object') return null;
	const { x, y, w, h } = c as Record<string, unknown>;
	if (![x, y, w, h].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
	const cx = clamp01(x as number);
	const cy = clamp01(y as number);
	const cw = Math.min(1 - cx, clamp01(w as number));
	const ch = Math.min(1 - cy, clamp01(h as number));
	if (cw < 0.05 || ch < 0.05) return null;
	if (cx === 0 && cy === 0 && cw === 1 && ch === 1) return null;
	return { x: round3(cx), y: round3(cy), w: round3(cw), h: round3(ch) };
}

export const fieldsOf = (m: Media): MediaFields => ({
	alt: m.alt,
	caption: m.caption,
	credit: m.credit,
	focalX: m.focalX,
	focalY: m.focalY,
	crop: m.crop,
	releaseOnFile: m.releaseOnFile,
	releaseBy: m.releaseBy
});

/** Ready for a public page: active, described, and a photo release on file with who approved it. */
export function isPublicReady(m: Pick<Media, 'status' | 'alt' | 'releaseOnFile' | 'releaseBy'>) {
	return m.status === 'active' && !!m.alt.trim() && m.releaseOnFile && !!m.releaseBy.trim();
}

export const isMediaId = (id: string) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);

/** Where one web size lives in R2, and the address the app serves it from. */
export const mediaKey = (id: string, width: number) => `media/${id}/${width}.jpg`;
export const mediaUrl = (id: string, width: number) => `/media/${id}/${width}.jpg`;

/** `src`, `srcset` and the focal point for an <img>, from a picture's stored sizes. */
export function mediaImage(
	m: Pick<Media, 'id' | 'sizes' | 'width' | 'height' | 'alt' | 'focalX' | 'focalY'>
) {
	const sizes = m.sizes.length ? m.sizes : [m.width];
	return {
		src: mediaUrl(m.id, sizes[0]),
		srcset: sizes.map((w) => `${mediaUrl(m.id, w)} ${w}w`).join(', '),
		alt: m.alt,
		width: m.width,
		height: m.height,
		objectPosition: `${Math.round(m.focalX * 100)}% ${Math.round(m.focalY * 100)}%`
	};
}

export type MediaProblem =
	| 'no-alt'
	| 'too-long'
	| 'no-file'
	| 'type'
	| 'too-big'
	| 'mismatch'
	| 'release-who'
	| 'not-found'
	| 'conflict'
	| 'bad-id';

export const MEDIA_PROBLEM_WORDS: Record<MediaProblem, string> = {
	'no-alt': 'Describe the picture for people who cannot see it. This is required.',
	'too-long': 'One of the boxes is too long. Shorten it and try again.',
	'no-file': 'No picture came through. Pick it again.',
	type: 'Use a JPEG, PNG or WebP picture.',
	'too-big': 'That picture is too big even after shrinking. Try a smaller one.',
	mismatch: 'That file does not look like a picture. Try saving it again.',
	'release-who': 'Say who approved the photo release.',
	'not-found': 'That picture is not in the library.',
	conflict: 'Someone else changed this picture while you were editing. Reload to see their change.',
	'bad-id': 'That picture name cannot be used.'
};

export type MediaResult<T = Media> = { ok: true; media: T } | { ok: false; problem: MediaProblem };

/** Check the words an editor typed; returns cleaned fields or a problem. */
export function cleanFields(
	input: Partial<MediaFields>,
	base?: MediaFields
): { ok: true; fields: MediaFields } | { ok: false; problem: MediaProblem } {
	const f: MediaFields = {
		alt: (input.alt ?? base?.alt ?? '').trim(),
		caption: (input.caption ?? base?.caption ?? '').trim(),
		credit: (input.credit ?? base?.credit ?? '').trim(),
		focalX: round3(clamp01(input.focalX ?? base?.focalX ?? 0.5)),
		focalY: round3(clamp01(input.focalY ?? base?.focalY ?? 0.5)),
		crop: normCrop(input.crop === undefined ? base?.crop : input.crop),
		releaseOnFile: input.releaseOnFile ?? base?.releaseOnFile ?? false,
		releaseBy: (input.releaseBy ?? base?.releaseBy ?? '').trim()
	};
	if (!f.alt) return { ok: false, problem: 'no-alt' };
	if (
		f.alt.length > MEDIA_LIMITS.alt ||
		f.caption.length > MEDIA_LIMITS.caption ||
		f.credit.length > MEDIA_LIMITS.credit ||
		f.releaseBy.length > MEDIA_LIMITS.releaseBy
	)
		return { ok: false, problem: 'too-long' };
	if (f.releaseOnFile && !f.releaseBy) return { ok: false, problem: 'release-who' };
	if (!f.releaseOnFile) f.releaseBy = '';
	return { ok: true, fields: f };
}

function looksLike(mime: MediaMime, b: Uint8Array): boolean {
	if (mime === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8;
	if (mime === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
	return (
		String.fromCharCode(...b.slice(0, 4)) === 'RIFF' &&
		String.fromCharCode(...b.slice(8, 12)) === 'WEBP'
	);
}

/** A new id from the file name: "Choir loft.jpg" -> "choir-loft-3f9a". */
export function newMediaId(name: string, rand = crypto.randomUUID()): string {
	const stem =
		name
			.replace(/\.[a-z0-9]+$/i, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.slice(0, 40) || 'picture';
	return `${stem}-${rand.replace(/-/g, '').slice(0, 6)}`;
}

async function addRevision(
	db: D1Database,
	id: string,
	action: MediaRevision['action'],
	data: MediaFields,
	by: string,
	at: string
) {
	await db
		.prepare(
			`INSERT INTO media_revisions (media_id, action, data, edited_by, edited_at) VALUES (?, ?, ?, ?, ?)`
		)
		.bind(id, action, JSON.stringify(data), who(by), at)
		.run();
}

export interface UploadFile {
	width: number;
	bytes: Uint8Array;
	mime: string;
}

/**
 * Store a new picture: its web-size files in R2, then its row. `files` are the browser-shrunk
 * copies, one per width; the widest sets the stored width and height.
 */
export async function createMedia(
	db: D1Database,
	bucket: R2Bucket,
	input: { name: string; files: UploadFile[]; fields: Partial<MediaFields>; id?: string },
	by: string,
	now = new Date()
): Promise<MediaResult> {
	const clean = cleanFields(input.fields);
	if (!clean.ok) return clean;
	const files = input.files.filter((f) => f.bytes.length > 0).sort((a, b) => a.width - b.width);
	if (!files.length) return { ok: false, problem: 'no-file' };
	let dims: { width: number; height: number } | null = null;
	for (const f of files) {
		const mime = f.mime.split(';')[0].trim().toLowerCase() as MediaMime;
		if (!MEDIA_MIMES.includes(mime)) return { ok: false, problem: 'type' };
		if (f.bytes.length > MEDIA_LIMITS.fileBytes) return { ok: false, problem: 'too-big' };
		if (!looksLike(mime, f.bytes)) return { ok: false, problem: 'mismatch' };
		const d = imageSize(mime, f.bytes);
		if (!d) return { ok: false, problem: 'mismatch' };
		dims = d;
	}
	const id = input.id ?? newMediaId(input.name);
	if (!isMediaId(id)) return { ok: false, problem: 'bad-id' };
	const at = now.toISOString();
	const sizes = files.map((f) => f.width);
	for (const f of files)
		await bucket.put(mediaKey(id, f.width), f.bytes, {
			httpMetadata: { contentType: f.mime.split(';')[0].trim().toLowerCase() }
		});
	const fl = clean.fields;
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, caption, credit, mime, width, height, sizes, bytes,
			   focal_x, focal_y, crop, release_on_file, release_by, release_at,
			   created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			input.name.slice(0, MEDIA_LIMITS.name),
			fl.alt,
			fl.caption,
			fl.credit,
			files[files.length - 1].mime.split(';')[0].trim().toLowerCase(),
			dims!.width,
			dims!.height,
			JSON.stringify(sizes),
			files.reduce((n, f) => n + f.bytes.length, 0),
			fl.focalX,
			fl.focalY,
			fl.crop ? JSON.stringify(fl.crop) : null,
			fl.releaseOnFile ? 1 : 0,
			fl.releaseBy,
			fl.releaseOnFile ? at : null,
			at,
			who(by),
			at,
			who(by)
		)
		.run();
	await addRevision(db, id, 'create', fl, by, at);
	return { ok: true, media: (await getMedia(db, id))! };
}

export async function getMedia(db: D1Database, id: string): Promise<Media | null> {
	if (!isMediaId(id)) return null;
	const r = await db.prepare(`SELECT * FROM media WHERE id = ?`).bind(id).first<Row>();
	return r ? toMedia(r) : null;
}

export type MediaFilter = 'all' | 'ready' | 'needs-release' | 'archived';

export async function listMedia(
	db: D1Database,
	opts: { q?: string; filter?: MediaFilter } = {}
): Promise<Media[]> {
	const filter = opts.filter ?? 'all';
	const where: string[] = [filter === 'archived' ? `status = 'archived'` : `status = 'active'`];
	if (filter === 'ready') where.push(`release_on_file = 1 AND release_by <> '' AND alt <> ''`);
	if (filter === 'needs-release') where.push(`(release_on_file = 0 OR release_by = '')`);
	const binds: string[] = [];
	const q = (opts.q ?? '').trim().toLowerCase().slice(0, 80);
	if (q) {
		where.push(
			`(lower(alt) LIKE ? OR lower(caption) LIKE ? OR lower(name) LIKE ? OR lower(credit) LIKE ? OR id LIKE ?)`
		);
		const like = `%${q.replace(/[%_]/g, '')}%`;
		binds.push(like, like, like, like, like);
	}
	const { results } = await db
		.prepare(`SELECT * FROM media WHERE ${where.join(' AND ')} ORDER BY updated_at DESC LIMIT 500`)
		.bind(...binds)
		.all<Row>();
	return results.map(toMedia);
}

/** Save an editor's changes. `expectedUpdatedAt` guards against two people editing at once. */
export async function saveMedia(
	db: D1Database,
	id: string,
	input: Partial<MediaFields>,
	by: string,
	opts: { expectedUpdatedAt?: string; now?: Date; action?: 'save' | 'restore' } = {}
): Promise<MediaResult> {
	const m = await getMedia(db, id);
	if (!m) return { ok: false, problem: 'not-found' };
	if (opts.expectedUpdatedAt && opts.expectedUpdatedAt !== m.updatedAt)
		return { ok: false, problem: 'conflict' };
	const clean = cleanFields(input, fieldsOf(m));
	if (!clean.ok) return clean;
	const f = clean.fields;
	const at = (opts.now ?? new Date()).toISOString();
	const releaseAt = f.releaseOnFile ? (m.releaseOnFile ? m.releaseAt : at) : null;
	await db
		.prepare(
			`UPDATE media SET alt = ?, caption = ?, credit = ?, focal_x = ?, focal_y = ?, crop = ?,
			   release_on_file = ?, release_by = ?, release_at = ?, updated_at = ?, updated_by = ?
			 WHERE id = ?`
		)
		.bind(
			f.alt,
			f.caption,
			f.credit,
			f.focalX,
			f.focalY,
			f.crop ? JSON.stringify(f.crop) : null,
			f.releaseOnFile ? 1 : 0,
			f.releaseBy,
			releaseAt,
			at,
			who(by),
			id
		)
		.run();
	await addRevision(db, id, opts.action ?? 'save', f, by, at);
	return { ok: true, media: (await getMedia(db, id))! };
}

async function setStatus(
	db: D1Database,
	id: string,
	to: MediaStatus,
	by: string,
	now = new Date()
): Promise<MediaResult> {
	const m = await getMedia(db, id);
	if (!m) return { ok: false, problem: 'not-found' };
	const at = now.toISOString();
	await db
		.prepare(
			`UPDATE media SET status = ?, archived_at = ?, archived_by = ?, updated_at = ?, updated_by = ? WHERE id = ?`
		)
		.bind(to, to === 'archived' ? at : null, to === 'archived' ? who(by) : null, at, who(by), id)
		.run();
	await addRevision(db, id, to === 'archived' ? 'archive' : 'unarchive', fieldsOf(m), by, at);
	return { ok: true, media: (await getMedia(db, id))! };
}

export const archiveMedia = (db: D1Database, id: string, by: string, now?: Date) =>
	setStatus(db, id, 'archived', by, now);
export const unarchiveMedia = (db: D1Database, id: string, by: string, now?: Date) =>
	setStatus(db, id, 'active', by, now);

export async function listMediaRevisions(db: D1Database, id: string): Promise<MediaRevision[]> {
	const { results } = await db
		.prepare(`SELECT * FROM media_revisions WHERE media_id = ? ORDER BY id DESC LIMIT 100`)
		.bind(id)
		.all<{
			id: number;
			media_id: string;
			action: MediaRevision['action'];
			data: string;
			edited_by: string;
			edited_at: string;
		}>();
	return results.map((r) => ({
		id: r.id,
		mediaId: r.media_id,
		action: r.action,
		data: parseJson<MediaFields>(r.data, {} as MediaFields),
		editedBy: r.edited_by,
		editedAt: r.edited_at
	}));
}

/** Put an earlier revision's words, focal point and release back (as a new revision). */
export async function restoreMedia(
	db: D1Database,
	id: string,
	revisionId: number,
	by: string,
	now?: Date
): Promise<MediaResult> {
	const r = await db
		.prepare(`SELECT data FROM media_revisions WHERE id = ? AND media_id = ?`)
		.bind(revisionId, id)
		.first<{ data: string }>();
	if (!r) return { ok: false, problem: 'not-found' };
	return saveMedia(db, id, parseJson<MediaFields>(r.data, {} as MediaFields), by, {
		now,
		action: 'restore'
	});
}

/**
 * Where each picture is used. `code` maps picture ids to the pages that show them from the
 * app's own content (src/lib/content/photos.ts); `docs` are editable documents whose meta or
 * body mention `media:<id>`.
 */
export async function mediaUsage(
	db: D1Database,
	code: Record<string, readonly string[]> = {}
): Promise<Record<string, string[]>> {
	const out: Record<string, string[]> = {};
	for (const [id, pages] of Object.entries(code)) out[id] = [...pages];
	const { results } = await db
		.prepare(
			`SELECT kind, slug, title, meta, body FROM documents
			 WHERE status <> 'archived' AND (meta LIKE '%media:%' OR body LIKE '%media:%')`
		)
		.all<{ kind: string; slug: string; title: string; meta: string; body: string }>();
	for (const d of results) {
		const ids = new Set(
			[...`${d.meta}\n${d.body}`.matchAll(/media:([a-z0-9][a-z0-9-]{0,63})/g)].map((x) => x[1])
		);
		for (const id of ids) {
			const label = d.title || d.slug;
			(out[id] ??= []).includes(label) || out[id].push(label);
		}
	}
	return out;
}
