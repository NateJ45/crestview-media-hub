// The media library (tables media + media_revisions, migrations/0014; files in R2, binding MEDIA).
// /admin/media lists, searches and edits pictures; public pages use only pictures with a photo
// release on file (`isPublicReady`). Archive, never delete: an archived picture keeps its files
// and revisions and can come back.
//
// The browser shrinks every picture to the web sizes before upload (MediaUpload.svelte), so the
// app never stores an original. These helpers do not check who is asking: every route calls
// requireCan(locals, 'media.upload', url) first and passes the person's rota name as `by`.
import { imageSize } from '#lib/editor/image-size.js';
import { isH264, looksLikeMp4, mp4Info } from './media-video';
import { audit, todayIso } from './db';
import { mediaHolds, wordsNameAnyone, wordsNameMinor } from './minors';

/** The naming check: leaders (`minors.read`) may name adults; anyone else may name nobody. */
const wordsNamePerson = (db: D1Database, id: string | null, f: MediaFields, minorsRead: boolean) =>
	minorsRead ? wordsNameMinor(db, id, f) : wordsNameAnyone(db, id, f);
import { stripLocation } from './strip-location';

export const MEDIA_LIMITS = {
	alt: 300,
	caption: 400,
	credit: 120,
	name: 200,
	releaseBy: 80,
	/** One web-size file, after the browser has shrunk it. */
	fileBytes: 3_000_000,
	/** The widths the browser makes (never wider than the picture itself). */
	widths: [1200, 2400] as const,
	/** The small WebP widths the browser also makes, for phones and tiles (only below the first JPEG). */
	small: [480, 800] as const,
	/** One video file (MP4, H.264). Short clips only: a hero loop, a few seconds of worship. */
	videoBytes: 20_000_000
};

export const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MEDIA_MIMES = [...IMAGE_MIMES, 'video/mp4'] as const;
export type MediaMime = (typeof MEDIA_MIMES)[number];
export type MediaKind = 'image' | 'video';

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
	kind: MediaKind;
	width: number;
	height: number;
	/** The JPEG widths stored in R2, smallest first. */
	sizes: number[];
	/** The small WebP widths stored beside them (media/<id>/<width>.webp), smallest first. */
	small: number[];
	bytes: number;
	/** Videos only: seconds. */
	duration: number | null;
	/** Videos only: a library picture's id, 'own' (media/<id>/poster.jpg) or null. */
	poster: string | null;
	focalX: number;
	focalY: number;
	crop: Crop | null;
	releaseOnFile: boolean;
	releaseBy: string;
	releaseAt: string | null;
	/**
	 * Held from public pages for someone in it (docs/REFERENCE.md "Under 18s"). A yes or no only: who, and
	 * why, is read with `mediaHolds` for `minors.read` pages alone.
	 */
	held: boolean;
	/** The shoot it came from (the shoot pipeline, docs/REFERENCE.md "Shoot board"); null when unlinked. */
	shootId: string | null;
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
	small?: string;
	bytes: number;
	duration: number | null;
	poster: string | null;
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
	shoot_id?: string | null;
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
	const mime = (MEDIA_MIMES as readonly string[]).includes(r.mime)
		? (r.mime as MediaMime)
		: 'image/jpeg';
	return {
		id: r.id,
		status: r.status,
		name: r.name,
		alt: r.alt,
		caption: r.caption,
		credit: r.credit,
		mime,
		kind: mime === 'video/mp4' ? 'video' : 'image',
		width: r.width,
		height: r.height,
		sizes: parseJson<number[]>(r.sizes, []).filter((n) => Number.isInteger(n)),
		small: parseJson<number[]>(r.small ?? '[]', [])
			.filter((n) => Number.isInteger(n) && n > 0)
			.sort((a, b) => a - b),
		bytes: r.bytes,
		duration: r.duration ?? null,
		poster: r.poster ?? null,
		focalX: r.focal_x,
		focalY: r.focal_y,
		crop: normCrop(parseJson<Crop | null>(r.crop, null)),
		releaseOnFile: r.release_on_file === 1,
		releaseBy: r.release_by,
		releaseAt: r.release_at,
		held: false,
		shootId: r.shoot_id ?? null,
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

/**
 * Ready for a public page: active, described, a photo release on file with who approved it, and
 * not held for an under-18 in it. The release rule never gives way to the second.
 */
export function isPublicReady(
	m: Pick<Media, 'status' | 'alt' | 'releaseOnFile' | 'releaseBy' | 'held'>
) {
	return (
		m.status === 'active' && !!m.alt.trim() && m.releaseOnFile && !!m.releaseBy.trim() && !m.held
	);
}

/** Library rows as pictures, each marked when it is held. */
async function withHolds(db: D1Database, rows: Row[]): Promise<Media[]> {
	const media = rows.map(toMedia);
	const holds = await mediaHolds(db, media);
	return media.map((m) => (holds.has(m.id) ? { ...m, held: true } : m));
}

export const isMediaId = (id: string) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);

/** Where one web size lives in R2, and the address the app serves it from. */
export const mediaKey = (id: string, width: number) => `media/${id}/${width}.jpg`;
export const mediaUrl = (id: string, width: number) => `/media/${id}/${width}.jpg`;
/** A video's file, and the JPEG poster stored with it ('own'). */
/** A small WebP copy (MEDIA_LIMITS.small), made in the browser like the JPEGs. */
export const smallKey = (id: string, width: number) => `media/${id}/${width}.webp`;
export const smallUrl = (id: string, width: number) => `/media/${id}/${width}.webp`;
export const videoKey = (id: string) => `media/${id}/video.mp4`;
export const videoUrl = (id: string) => `/media/${id}/video.mp4`;
export const posterKey = (id: string) => `media/${id}/poster.jpg`;
export const posterUrl = (id: string) => `/media/${id}/poster.jpg`;
export const OWN_POSTER = 'own';

export const isVideo = (m: Pick<Media, 'kind'>) => m.kind === 'video';

/** `src`, `srcset` and the focal point for an <img>, from a picture's stored sizes. */
export function mediaImage(
	m: Pick<Media, 'id' | 'sizes' | 'width' | 'height' | 'alt' | 'focalX' | 'focalY'> &
		Partial<Pick<Media, 'small'>>
) {
	const sizes = m.sizes.length ? m.sizes : [m.width];
	// The small WebP copies first (a phone or a tile takes one of them), then the JPEGs. The
	// plain `src` stays the first JPEG, for anything that reads no srcset.
	const small = (m.small ?? []).filter((w) => w < sizes[0]);
	return {
		src: mediaUrl(m.id, sizes[0]),
		srcset: [
			...small.map((w) => `${smallUrl(m.id, w)} ${w}w`),
			...sizes.map((w) => `${mediaUrl(m.id, w)} ${w}w`)
		].join(', '),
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
	| 'video-mismatch'
	| 'release-who'
	| 'names-minor'
	| 'not-found'
	| 'conflict'
	| 'bad-id'
	| 'video-too-big'
	| 'codec'
	| 'poster'
	| 'outside-batch';

export const MEDIA_PROBLEM_WORDS: Record<MediaProblem, string> = {
	'no-alt': 'Describe the picture for people who cannot see it. This is required.',
	'too-long': 'One of the boxes is too long. Shorten it and try again.',
	'no-file': 'No picture came through. Pick it again.',
	type: 'Use a JPEG, PNG or WebP picture, or an MP4 video.',
	'too-big': 'That picture is too big even after shrinking. Try a smaller one.',
	mismatch: 'That file does not look like a picture. Try saving it again.',
	'video-mismatch': 'That file does not look like an MP4 video. Export it again and try once more.',
	'release-who': 'Say who approved the photo release.',
	'names-minor':
		'Take the names of people out of the description, caption and "Photo by", then save again.',
	'not-found': 'That picture is not in the library.',
	conflict: 'Someone else changed this picture while you were editing. Reload to see their change.',
	'bad-id': 'That picture name cannot be used.',
	'video-too-big': 'That video is over 20 MB. Trim it or export it smaller, then try again.',
	codec: 'Use an MP4 saved as H.264 (most phones and editors call it "H.264" or "AVC").',
	poster: 'That still picture cannot be used. Pick a JPEG, or a picture from the library.',
	'outside-batch':
		'Some of those were not added in the batch you are working on, so nothing was changed. Show the batch again and pick from it.'
};

export type MediaResult<T = Media> = { ok: true; media: T } | { ok: false; problem: MediaProblem };

/** Check the words an editor typed; returns cleaned fields or a problem. */
export function cleanFields(
	input: Partial<MediaFields>,
	base?: MediaFields,
	/** A bulk upload may arrive with no description yet; it is never public until one is written. */
	opts: { allowBlankAlt?: boolean } = {}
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
	if (!f.alt && !opts.allowBlankAlt) return { ok: false, problem: 'no-alt' };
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
	if (mime === 'video/mp4') return looksLikeMp4(b);
	if (mime === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8;
	if (mime === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
	return (
		String.fromCharCode(...b.slice(0, 4)) === 'RIFF' &&
		String.fromCharCode(...b.slice(8, 12)) === 'WEBP'
	);
}

/** What the first bytes say the file is (never the name or the browser's type), or null. */
export function sniffMedia(b: Uint8Array): MediaMime | null {
	return MEDIA_MIMES.find((m) => looksLike(m, b)) ?? null;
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
	input: {
		name: string;
		files: UploadFile[];
		/** The small WebP copies (MEDIA_LIMITS.small); any that do not fit are left out, never refused. */
		small?: UploadFile[];
		fields: Partial<MediaFields>;
		id?: string;
		/** Bulk upload: the description may be blank for now (see cleanFields). */
		draft?: boolean;
		/** May this person know who is under 18? Without it the words may name nobody (wordsNamePerson). */
		minorsRead?: boolean;
		/** "From which shoot?" (BulkUpload): linked only when the shoot exists and is not archived. */
		shootId?: string | null;
	},
	by: string,
	now = new Date()
): Promise<MediaResult> {
	const clean = cleanFields(input.fields, undefined, { allowBlankAlt: input.draft });
	if (!clean.ok) return clean;
	if (await wordsNamePerson(db, null, clean.fields, input.minorsRead ?? true))
		return { ok: false, problem: 'names-minor' };
	const files = input.files.filter((f) => f.bytes.length > 0).sort((a, b) => a.width - b.width);
	if (!files.length) return { ok: false, problem: 'no-file' };
	let dims: { width: number; height: number } | null = null;
	for (const f of files) {
		const mime = f.mime.split(';')[0].trim().toLowerCase() as MediaMime;
		if (!(IMAGE_MIMES as readonly string[]).includes(mime)) return { ok: false, problem: 'type' };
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
	// Location never reaches the library (strip-location.ts): every copy loses its GPS first.
	for (const f of files) f.bytes = stripLocation(f.mime, f.bytes).bytes;
	for (const f of files)
		await bucket.put(mediaKey(id, f.width), f.bytes, {
			httpMetadata: { contentType: f.mime.split(';')[0].trim().toLowerCase() }
		});
	const small = smallFiles(input.small ?? [], files[0].width);
	for (const f of small) {
		f.bytes = stripLocation('image/webp', f.bytes).bytes;
		await bucket.put(smallKey(id, f.width), f.bytes, {
			httpMetadata: { contentType: 'image/webp' }
		});
	}
	const fl = clean.fields;
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, caption, credit, mime, width, height, sizes, bytes,
			   focal_x, focal_y, crop, release_on_file, release_by, release_at,
			   created_at, created_by, updated_at, updated_by, small)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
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
			who(by),
			JSON.stringify(small.map((f) => f.width))
		)
		.run();
	await addRevision(db, id, 'create', fl, by, at);
	if (input.shootId) await linkShoot(db, id, input.shootId);
	return { ok: true, media: (await getMedia(db, id))! };
}

/**
 * The small WebP copies worth keeping: a real WebP of an allowed width, narrower than the first
 * JPEG (`below`), one per width, smallest first. A copy that does not fit is dropped, not refused:
 * the picture is fine without it (older browsers send none).
 */
export function smallFiles(files: UploadFile[], below: number): UploadFile[] {
	const seen = new Set<number>();
	return files
		.filter((f) => {
			const mime = f.mime.split(';')[0].trim().toLowerCase();
			if (mime !== 'image/webp' || !f.bytes.length || f.bytes.length > MEDIA_LIMITS.fileBytes)
				return false;
			if (!(MEDIA_LIMITS.small as readonly number[]).includes(f.width) || f.width >= below)
				return false;
			if (!looksLike('image/webp', f.bytes) || seen.has(f.width)) return false;
			const d = imageSize('image/webp', f.bytes);
			if (!d || d.width !== f.width) return false;
			seen.add(f.width);
			return true;
		})
		.sort((a, b) => a.width - b.width);
}

export async function getMedia(db: D1Database, id: string): Promise<Media | null> {
	if (!isMediaId(id)) return null;
	const r = await db.prepare(`SELECT * FROM media WHERE id = ?`).bind(id).first<Row>();
	return r ? (await withHolds(db, [r]))[0] : null;
}

/** D1 allows 100 bound values a statement; stay under it. */
const IN_CHUNK = 90;

/**
 * Many library items at once, by id: one query per 90 ids plus one holds check for them all,
 * where a getMedia per id costs two or more round trips each (docs/PERFORMANCE.md). Ids that
 * are not valid or not in the library are simply absent from the map.
 */
export async function getMediaMany(
	db: D1Database,
	ids: Iterable<string>
): Promise<Map<string, Media>> {
	const want = [...new Set(ids)].filter(isMediaId);
	const out = new Map<string, Media>();
	if (!want.length) return out;
	const chunks: string[][] = [];
	for (let i = 0; i < want.length; i += IN_CHUNK) chunks.push(want.slice(i, i + IN_CHUNK));
	const rows = (
		await Promise.all(
			chunks.map((c) =>
				db
					.prepare(`SELECT * FROM media WHERE id IN (${c.map(() => '?').join(', ')})`)
					.bind(...c)
					.all<Row>()
			)
		)
	).flatMap((r) => r.results);
	for (const m of await withHolds(db, rows)) out.set(m.id, m);
	return out;
}

/**
 * A video's poster, the still shown before it plays: a picture already in the library (by id),
 * a JPEG sent with the video (stored at media/<id>/poster.jpg), or none.
 */
export type PosterInput = { id: string } | { bytes: Uint8Array; mime: string } | null;

async function checkPoster(
	db: D1Database,
	poster: PosterInput
): Promise<{ ok: true } | { ok: false; problem: MediaProblem }> {
	if (!poster) return { ok: true };
	if ('id' in poster) {
		const p = await getMedia(db, poster.id);
		return p && !isVideo(p) && p.status === 'active'
			? { ok: true }
			: { ok: false, problem: 'poster' };
	}
	const mime = poster.mime.split(';')[0].trim().toLowerCase();
	if (
		mime !== 'image/jpeg' ||
		!poster.bytes.length ||
		poster.bytes.length > MEDIA_LIMITS.fileBytes ||
		!looksLike('image/jpeg', poster.bytes) ||
		!imageSize('image/jpeg', poster.bytes)
	)
		return { ok: false, problem: 'poster' };
	return { ok: true };
}

const posterValue = (poster: PosterInput) =>
	!poster ? null : 'id' in poster ? poster.id : OWN_POSTER;

/** A form's `poster-small-<width>` files (media-upload.ts `posterSmall`). */
export async function posterSmallFrom(form: FormData): Promise<UploadFile[]> {
	const out: UploadFile[] = [];
	for (const w of MEDIA_LIMITS.small) {
		const f = form.get(`poster-small-${w}`);
		if (f instanceof File && f.size)
			out.push({ width: w, mime: f.type, bytes: new Uint8Array(await f.arrayBuffer()) });
	}
	return out;
}

/**
 * A poster sent with a video gets small WebP copies like a picture's (2026-12-11): stored at the
 * video's own small keys (media/<id>/<width>.webp) and listed in its `small`. Only below the
 * poster's own width; a library poster or none has none (the library picture has its own).
 */
async function putPosterSmall(
	bucket: R2Bucket,
	id: string,
	poster: PosterInput,
	files: UploadFile[] | undefined
): Promise<number[]> {
	if (!poster || !('bytes' in poster)) return [];
	const size = imageSize('image/jpeg', poster.bytes);
	if (!size) return [];
	const small = smallFiles(files ?? [], size.width);
	for (const f of small) {
		f.bytes = stripLocation('image/webp', f.bytes).bytes;
		await bucket.put(smallKey(id, f.width), f.bytes, {
			httpMetadata: { contentType: 'image/webp' }
		});
	}
	return small.map((f) => f.width);
}

/**
 * Store a new video: the MP4 in R2 (and its poster JPEG when one is sent), then its row. The
 * server reads width, height, duration and codec from the file itself: only H.264 MP4s are
 * kept, because every phone plays them.
 */
export async function createVideo(
	db: D1Database,
	bucket: R2Bucket,
	input: {
		name: string;
		file: { bytes: Uint8Array; mime: string };
		poster?: PosterInput;
		/** Small WebP copies of a poster sent with the video (MEDIA_LIMITS.small); never refused. */
		posterSmall?: UploadFile[];
		fields: Partial<MediaFields>;
		id?: string;
		/** Bulk upload: the description may be blank for now (see cleanFields). */
		draft?: boolean;
		/** May this person know who is under 18? Without it the words may name nobody (wordsNamePerson). */
		minorsRead?: boolean;
		/** "From which shoot?" (BulkUpload): linked only when the shoot exists and is not archived. */
		shootId?: string | null;
	},
	by: string,
	now = new Date()
): Promise<MediaResult> {
	const clean = cleanFields(input.fields, undefined, { allowBlankAlt: input.draft });
	if (!clean.ok) return clean;
	if (await wordsNamePerson(db, null, clean.fields, input.minorsRead ?? true))
		return { ok: false, problem: 'names-minor' };
	const { bytes } = input.file;
	if (!bytes.length) return { ok: false, problem: 'no-file' };
	if (input.file.mime.split(';')[0].trim().toLowerCase() !== 'video/mp4')
		return { ok: false, problem: 'type' };
	if (bytes.length > MEDIA_LIMITS.videoBytes) return { ok: false, problem: 'video-too-big' };
	if (!looksLikeMp4(bytes)) return { ok: false, problem: 'video-mismatch' };
	const info = mp4Info(bytes);
	if (!info) return { ok: false, problem: 'video-mismatch' };
	if (!isH264(info.codec)) return { ok: false, problem: 'codec' };
	const poster = input.poster ?? null;
	const pc = await checkPoster(db, poster);
	if (!pc.ok) return pc;
	const id = input.id ?? newMediaId(input.name);
	if (!isMediaId(id)) return { ok: false, problem: 'bad-id' };
	const at = now.toISOString();
	// Location never reaches the library (strip-location.ts): the film and its poster lose it.
	await bucket.put(videoKey(id), stripLocation('video/mp4', bytes).bytes, {
		httpMetadata: { contentType: 'video/mp4' }
	});
	if (poster && 'bytes' in poster)
		await bucket.put(posterKey(id), stripLocation('image/jpeg', poster.bytes).bytes, {
			httpMetadata: { contentType: 'image/jpeg' }
		});
	const small = await putPosterSmall(bucket, id, poster, input.posterSmall);
	const fl = clean.fields;
	await db
		.prepare(
			`INSERT INTO media (id, name, alt, caption, credit, mime, width, height, sizes, bytes,
			   duration, poster, focal_x, focal_y, crop, release_on_file, release_by, release_at,
			   created_at, created_by, updated_at, updated_by, small)
			 VALUES (?, ?, ?, ?, ?, 'video/mp4', ?, ?, '[]', ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			id,
			input.name.slice(0, MEDIA_LIMITS.name),
			fl.alt,
			fl.caption,
			fl.credit,
			info.width,
			info.height,
			bytes.length,
			info.duration,
			posterValue(poster),
			fl.focalX,
			fl.focalY,
			fl.releaseOnFile ? 1 : 0,
			fl.releaseBy,
			fl.releaseOnFile ? at : null,
			at,
			who(by),
			at,
			who(by),
			JSON.stringify(small)
		)
		.run();
	await addRevision(db, id, 'create', { ...fl, crop: null }, by, at);
	if (input.shootId) await linkShoot(db, id, input.shootId);
	return { ok: true, media: (await getMedia(db, id))! };
}

/** Change a video's poster (a library picture, a new JPEG, or none). Saved as a revision. */
export async function setPoster(
	db: D1Database,
	bucket: R2Bucket,
	id: string,
	poster: PosterInput,
	by: string,
	now = new Date(),
	posterSmall?: UploadFile[]
): Promise<MediaResult> {
	const m = await getMedia(db, id);
	if (!m || !isVideo(m)) return { ok: false, problem: 'not-found' };
	if (poster && 'id' in poster && poster.id === id) return { ok: false, problem: 'poster' };
	const pc = await checkPoster(db, poster);
	if (!pc.ok) return pc;
	if (poster && 'bytes' in poster)
		await bucket.put(posterKey(id), stripLocation('image/jpeg', poster.bytes).bytes, {
			httpMetadata: { contentType: 'image/jpeg' }
		});
	const small = await putPosterSmall(bucket, id, poster, posterSmall);
	const at = now.toISOString();
	await db
		.prepare(`UPDATE media SET poster = ?, small = ?, updated_at = ?, updated_by = ? WHERE id = ?`)
		.bind(posterValue(poster), JSON.stringify(small), at, who(by), id)
		.run();
	await addRevision(db, id, 'save', fieldsOf(m), by, at);
	return { ok: true, media: (await getMedia(db, id))! };
}

export type PosterImage = {
	src: string;
	width: number;
	height: number;
	/** The small WebP copies first, then the JPEG: for an <img srcset> or pickPoster (poster.ts). */
	srcset: string;
};

/** A srcset of small copies (only those below `width`) and the JPEG at its own width. */
function posterSrcset(id: string, small: number[], src: string, width: number): string {
	return [
		...small.filter((w) => w < width).map((w) => `${smallUrl(id, w)} ${w}w`),
		`${src} ${width}w`
	].join(', ');
}

/**
 * The still for a video. `publicOnly` (public pages) drops a library picture that is not
 * itself ready; a poster sent with the video shares the video's own release.
 */
export async function videoPoster(
	db: D1Database,
	m: Pick<Media, 'id' | 'poster' | 'width' | 'height'> & Partial<Pick<Media, 'small'>>,
	opts: { publicOnly?: boolean; known?: Map<string, Media> } = {}
): Promise<PosterImage | null> {
	if (!m.poster) return null;
	if (m.poster === OWN_POSTER) {
		const src = posterUrl(m.id);
		const srcset = posterSrcset(m.id, m.small ?? [], src, m.width);
		return { src, width: m.width, height: m.height, srcset };
	}
	const p = opts.known ? (opts.known.get(m.poster) ?? null) : await getMedia(db, m.poster);
	if (!p || isVideo(p) || p.status !== 'active') return null;
	if (opts.publicOnly && !isPublicReady(p)) return null;
	const w = p.sizes.length ? p.sizes[p.sizes.length - 1] : p.width;
	const src = mediaUrl(p.id, w);
	const srcset = posterSrcset(p.id, p.small, src, Math.min(w, p.width));
	return { src, width: p.width, height: p.height, srcset };
}

/** What a public block needs to draw a library video. */
export interface PublicVideo {
	id: string;
	src: string;
	poster: string | null;
	/** The poster's small copies and JPEG as a srcset (null with no poster): pick with poster.ts. */
	posterSet: string | null;
	width: number;
	height: number;
	duration: number;
	alt: string;
	objectPosition: string;
}

/**
 * A `media:<id>` ref as a video a public page may show, or null: not a ref, not in the
 * library, not a video, or not isPublicReady (release ticked plus who approved it). Callers
 * fall back to their approved stills on null. Never throws.
 *
 * known (from getMediaMany, posters included) answers instead of D1: an id it lacks is not
 * in the library.
 */
export async function resolveVideo(
	db: D1Database,
	ref: string | null | undefined,
	known?: Map<string, Media>
): Promise<PublicVideo | null> {
	if (!ref || !/^media:[a-z0-9][a-z0-9-]{0,63}$/.test(ref)) return null;
	try {
		const id = ref.slice('media:'.length);
		const m = known ? (known.get(id) ?? null) : await getMedia(db, id);
		if (!m || !isVideo(m) || !isPublicReady(m)) return null;
		const poster = await videoPoster(db, m, { publicOnly: true, known });
		return {
			id: m.id,
			src: videoUrl(m.id),
			poster: poster?.src ?? null,
			posterSet: poster?.srcset ?? null,
			width: m.width,
			height: m.height,
			duration: m.duration ?? 0,
			alt: m.alt,
			objectPosition: `${Math.round(m.focalX * 100)}% ${Math.round(m.focalY * 100)}%`
		};
	} catch {
		return null;
	}
}

export type MediaFilter = 'all' | 'ready' | 'needs-release' | 'needs-details' | 'archived';

export async function listMedia(
	db: D1Database,
	opts: { q?: string; filter?: MediaFilter; kind?: MediaKind } = {}
): Promise<Media[]> {
	const filter = opts.filter ?? 'all';
	const where: string[] = [filter === 'archived' ? `status = 'archived'` : `status = 'active'`];
	if (opts.kind === 'video') where.push(`mime = 'video/mp4'`);
	if (opts.kind === 'image') where.push(`mime <> 'video/mp4'`);
	if (filter === 'ready') where.push(`release_on_file = 1 AND release_by <> '' AND alt <> ''`);
	if (filter === 'needs-release') where.push(`(release_on_file = 0 OR release_by = '')`);
	// Missing a description, the release tick or who approved it: what a bulk upload leaves to fill in.
	if (filter === 'needs-details')
		where.push(`(alt = '' OR release_on_file = 0 OR release_by = '')`);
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
	const media = await withHolds(db, results);
	return filter === 'ready' ? media.filter(isPublicReady) : media;
}

/** Save an editor's changes. `expectedUpdatedAt` guards against two people editing at once. */
export async function saveMedia(
	db: D1Database,
	id: string,
	input: Partial<MediaFields>,
	by: string,
	opts: {
		expectedUpdatedAt?: string;
		now?: Date;
		action?: 'save' | 'restore';
		minorsRead?: boolean;
	} = {}
): Promise<MediaResult> {
	const m = await getMedia(db, id);
	if (!m) return { ok: false, problem: 'not-found' };
	if (opts.expectedUpdatedAt && opts.expectedUpdatedAt !== m.updatedAt)
		return { ok: false, problem: 'conflict' };
	const clean = cleanFields(input, fieldsOf(m));
	if (!clean.ok) return clean;
	const f = clean.fields;
	if (await wordsNamePerson(db, id, f, opts.minorsRead ?? true))
		return { ok: false, problem: 'names-minor' };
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

/**
 * The upload batch rule (wave 2.6, decision 4). The library keeps no batch id, so a batch is the
 * pictures one person added on one church day: `created_by` is the person and the church-time
 * day of `created_at` is the day. "Show what needs details", "Save and next" and "Set release and
 * approver" all use this one rule (`?batch=today`), so a release is never set across other
 * people's or older uploads by mistake.
 */
export function inUploadBatch(
	m: Pick<Media, 'createdBy' | 'createdAt'>,
	by: string,
	today: string
): boolean {
	return m.createdBy === who(by) && todayIso(new Date(m.createdAt)) === today;
}

/** The batch only: the pictures `by` added on church day `today`. */
export const inBatch = (items: Media[], by: string, today: string) =>
	items.filter((m) => inUploadBatch(m, by, today));

export type ArchiveManyResult = { archived: string[]; missing: number };

/**
 * Archive several at once through the single archive (`archiveMedia`), so each picture gets its
 * own revision (who and when) and keeps its release and approver. Returns the ids that were
 * active and are now archived, which is what Undo brings back.
 */
export async function archiveManyMedia(
	db: D1Database,
	ids: string[],
	by: string,
	now?: Date
): Promise<ArchiveManyResult> {
	const found = await getMediaMany(db, ids);
	const archived: string[] = [];
	for (const id of ids) {
		const m = found.get(id);
		if (!m || m.status !== 'active') continue;
		const r = await archiveMedia(db, id, by, now);
		if (r.ok) archived.push(id);
	}
	return { archived, missing: ids.length - archived.length };
}

/** Undo of `archiveManyMedia`: each one back through the single restore (`unarchiveMedia`). */
export async function unarchiveManyMedia(
	db: D1Database,
	ids: string[],
	by: string,
	now?: Date
): Promise<string[]> {
	const found = await getMediaMany(db, ids);
	const back: string[] = [];
	for (const id of ids) {
		if (found.get(id)?.status !== 'archived') continue;
		const r = await unarchiveMedia(db, id, by, now);
		if (r.ok) back.push(id);
	}
	return back;
}

export type ReleaseManyResult =
	| {
			ok: true;
			set: number;
			/** Held for a person under 18 (never changed, never says who). */
			held: number;
			/** No description yet: the single page needs one before it saves. */
			needsAlt: number;
			/** Already had a release on file: left as it was. */
			already: number;
			/** The words would name a person under 18, or the picture is gone or archived. */
			other: number;
	  }
	| { ok: false; problem: MediaProblem };

/**
 * Set the photo release and who approved it for the pictures of ONE upload batch (see
 * `inUploadBatch`), each through `saveMedia`, the function the single picture page saves with, so
 * every picture records who ticked it and when and gets its own revision. A picture held for an
 * under-18 is skipped whole: the hold is never changed, bypassed or cleared (`isPublicReady` is
 * untouched). If any id is outside the batch nothing is written.
 */
export async function setReleaseMany(
	db: D1Database,
	ids: string[],
	releaseBy: string,
	by: string,
	opts: { today?: string; now?: Date } = {}
): Promise<ReleaseManyResult> {
	const approver = releaseBy.trim();
	if (!approver) return { ok: false, problem: 'release-who' };
	if (approver.length > MEDIA_LIMITS.releaseBy) return { ok: false, problem: 'too-long' };
	const today = opts.today ?? todayIso(opts.now ?? new Date());
	const found = await getMediaMany(db, ids);
	for (const id of ids) {
		const m = found.get(id);
		if (!m || !inUploadBatch(m, by, today)) return { ok: false, problem: 'outside-batch' };
	}
	const out = { ok: true as const, set: 0, held: 0, needsAlt: 0, already: 0, other: 0 };
	for (const id of ids) {
		const m = found.get(id)!;
		if (m.status !== 'active') out.other++;
		else if (m.held) out.held++;
		else if (m.releaseOnFile && m.releaseBy.trim()) out.already++;
		else if (!m.alt.trim()) out.needsAlt++;
		else {
			const r = await saveMedia(db, id, { releaseOnFile: true, releaseBy: approver }, by, {
				now: opts.now
			});
			if (r.ok) out.set++;
			else out.other++;
		}
	}
	return out;
}

/** "2 set, 1 held back": one line for the result, never saying who is in a held picture. */
export function releaseManyWords(r: Extract<ReleaseManyResult, { ok: true }>): string {
	const parts = [`${r.set} set`];
	if (r.held) parts.push(`${r.held} held back`);
	if (r.needsAlt)
		parts.push(`${r.needsAlt} need${r.needsAlt === 1 ? 's' : ''} a description first`);
	if (r.already) parts.push(`${r.already} already had a release`);
	if (r.other) parts.push(`${r.other} could not be changed`);
	return parts.join(', ');
}

// ---------- the shoot pipeline (docs/REFERENCE.md "Shoot board", docs/CREATIVE-TOOLS-PLAN.md part 2) ----------

/** Link a library item to a shoot: only a shoot that exists and is not archived. One write. */
async function linkShoot(db: D1Database, id: string, shootId: string): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE media SET shoot_id = ?1 WHERE id = ?2
			 AND EXISTS (SELECT 1 FROM shoots WHERE id = ?1 AND status != 'archived')`
		)
		.bind(shootId, id)
		.run();
	return (r.meta.changes ?? 0) > 0;
}

/**
 * Set or clear which shoot a library item came from (the edit form). Not a field of the
 * revision history: the link says where it came from, not what it shows. Audited, ids only.
 */
export async function setMediaShoot(
	db: D1Database,
	id: string,
	shootId: string | null,
	by: string
): Promise<boolean> {
	const m = await getMedia(db, id);
	if (!m) return false;
	if ((m.shootId ?? null) === (shootId || null)) return true;
	if (shootId) {
		if (!(await linkShoot(db, id, shootId))) return false;
	} else {
		await db.prepare(`UPDATE media SET shoot_id = NULL WHERE id = ?`).bind(id).run();
	}
	await audit(db, by, 'media.shoot', { id, shoot: shootId ?? null });
	return true;
}

/**
 * Library items linked to any of these shoots: one query per 90 ids plus one holds check, never
 * a query per shoot. Archived items come back too; the pipeline leaves them out.
 */
export async function mediaForShoots(
	db: D1Database,
	shootIds: readonly string[]
): Promise<Media[]> {
	const want = [...new Set(shootIds)].filter(Boolean);
	if (!want.length) return [];
	const chunks: string[][] = [];
	for (let i = 0; i < want.length; i += IN_CHUNK) chunks.push(want.slice(i, i + IN_CHUNK));
	const rows = (
		await Promise.all(
			chunks.map((c) =>
				db
					.prepare(`SELECT * FROM media WHERE shoot_id IN (${c.map(() => '?').join(', ')})`)
					.bind(...c)
					.all<Row>()
			)
		)
	).flatMap((r) => r.results);
	return withHolds(db, rows);
}
