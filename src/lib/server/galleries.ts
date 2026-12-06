// Galleries (D1 `galleries`, `gallery_items`, `gallery_links`, migration 0153). App-owned: nothing
// goes to the Sheet, nobody is emailed, nothing is deleted (a gallery is archived, a link is
// revoked). Audit rows hold ids and counts only, never a picture's words or who looked.
//
// These helpers do not check who is asking: routes call requireCan 'galleries.read' (and
// mayViewGallery per gallery) or 'galleries.manage'. A picture is read live from the library on
// every view and shown only while `isPublicReady` (which includes the under-18 hold).
import {
	DEFAULT_LINK_DAYS,
	GALLERY_LIMITS,
	LINK_DAYS,
	checkGalleryFields,
	downloadName,
	isGalleryId,
	teamsFromJson,
	teamsToJson,
	type Gallery,
	type LinkDays
} from '#lib/galleries.js';
import type { TeamId } from '#lib/teams.js';
import { audit } from './db.js';
import { fromB64, hmacKey, toB64 } from './go-links.js';
import {
	getMediaMany,
	isPublicReady,
	isVideo,
	mediaUrl,
	mediaImage,
	mediaKey,
	listMedia,
	type Media
} from './media.js';
import { zipStream, type ZipEntry } from './zip-stream.js';

type Row = {
	id: string;
	title: string;
	note: string;
	status: 'active' | 'archived';
	share_staff: number;
	teams: string;
	downloads: number;
	created_at: string;
	updated_at: string;
};

const COLS = 'id, title, note, status, share_staff, teams, downloads, created_at, updated_at';

const toGallery = (r: Row): Gallery => ({
	id: r.id,
	title: r.title,
	note: r.note,
	status: r.status,
	shareStaff: r.share_staff === 1,
	teams: teamsFromJson(r.teams),
	downloads: r.downloads,
	createdAt: r.created_at,
	updatedAt: r.updated_at
});

const newId = () =>
	Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) =>
		b.toString(16).padStart(2, '0')
	).join('');

/** Every gallery, newest first; the caller filters with mayViewGallery. */
export async function listGalleries(db: D1Database): Promise<(Gallery & { pictures: number })[]> {
	const { results } = await db
		.prepare(
			`SELECT ${COLS.split(', ')
				.map((c) => `g.${c}`)
				.join(', ')},
			        (SELECT COUNT(*) FROM gallery_items i WHERE i.gallery_id = g.id) AS pictures
			 FROM galleries g ORDER BY g.updated_at DESC LIMIT 200`
		)
		.all<Row & { pictures: number }>();
	return results.map((r) => ({ ...toGallery(r), pictures: r.pictures }));
}

export async function getGallery(db: D1Database, id: string): Promise<Gallery | null> {
	if (!isGalleryId(id)) return null;
	const r = await db.prepare(`SELECT ${COLS} FROM galleries WHERE id = ?`).bind(id).first<Row>();
	return r ? toGallery(r) : null;
}

export type SaveResult =
	{ ok: true; gallery: Gallery } | { ok: false; message: string; field?: 'title' | 'note' };

export async function createGallery(
	db: D1Database,
	input: { title: unknown; note?: unknown },
	by: string,
	now = new Date()
): Promise<SaveResult> {
	const c = checkGalleryFields({ title: input.title, note: input.note ?? '' });
	if (!c.ok) return c;
	const id = newId();
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO galleries (id, title, note, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, c.title, c.note, at, by, at, by)
		.run();
	await audit(db, by, 'gallery.create', { id });
	return { ok: true, gallery: (await getGallery(db, id))! };
}

/** The gallery's name, note and audience (one save). */
export async function saveGallery(
	db: D1Database,
	id: string,
	input: { title: unknown; note: unknown; shareStaff: unknown; teams: unknown },
	by: string,
	now = new Date()
): Promise<SaveResult> {
	const c = checkGalleryFields(input);
	if (!c.ok) return c;
	const r = await db
		.prepare(
			`UPDATE galleries SET title = ?, note = ?, share_staff = ?, teams = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND status = 'active'`
		)
		.bind(c.title, c.note, c.shareStaff ? 1 : 0, teamsToJson(c.teams), now.toISOString(), by, id)
		.run();
	if (!r.meta.changes) return { ok: false, message: 'That gallery is not there any more.' };
	await audit(db, by, 'gallery.save', { id, staff: c.shareStaff, teams: c.teams });
	return { ok: true, gallery: (await getGallery(db, id))! };
}

export async function archiveGallery(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const at = now.toISOString();
	const r = await db
		.prepare(
			`UPDATE galleries SET status = 'archived', archived_at = ?, updated_at = ?, updated_by = ?
			 WHERE id = ? AND status = 'active'`
		)
		.bind(at, at, by, id)
		.run();
	if (!r.meta.changes) return false;
	// Archiving a gallery turns its links off too.
	await db
		.prepare(`UPDATE gallery_links SET revoked_at = ? WHERE gallery_id = ? AND revoked_at IS NULL`)
		.bind(at, id)
		.run();
	await audit(db, by, 'gallery.archive', { id });
	return true;
}

export async function unarchiveGallery(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE galleries SET status = 'active', archived_at = NULL, updated_at = ?, updated_by = ?
			 WHERE id = ? AND status = 'archived'`
		)
		.bind(now.toISOString(), by, id)
		.run();
	if (r.meta.changes) await audit(db, by, 'gallery.unarchive', { id });
	return r.meta.changes > 0;
}

// ---- pictures ----

export async function galleryMediaIds(db: D1Database, id: string): Promise<string[]> {
	const { results } = await db
		.prepare(`SELECT media_id FROM gallery_items WHERE gallery_id = ? ORDER BY position, added_at`)
		.bind(id)
		.all<{ media_id: string }>();
	return results.map((r) => r.media_id);
}

/**
 * The gallery's pictures as a viewer may see them: read live from the library, only still-ready
 * photos (never a video), in the leader's order. A held or withdrawn picture is simply absent.
 */
export async function visiblePictures(db: D1Database, id: string): Promise<Media[]> {
	const ids = await galleryMediaIds(db, id);
	const found = await getMediaMany(db, ids);
	return ids.flatMap((i) => {
		const m = found.get(i);
		return m && !isVideo(m) && isPublicReady(m) ? [m] : [];
	});
}

/** Ready photos a leader can pick from (the library's own ready filter, never videos). */
export function pickablePictures(db: D1Database, q: string): Promise<Media[]> {
	return listMedia(db, { q, filter: 'ready', kind: 'image' });
}

/**
 * Set the gallery's pictures to exactly these, in this order. Anything not ready right now is
 * refused (so the hold can never be sidestepped by an old id) and counted in `skipped`.
 */
export async function setGalleryPictures(
	db: D1Database,
	id: string,
	wanted: readonly string[],
	by: string,
	now = new Date()
): Promise<{ ok: true; added: number; skipped: number } | { ok: false; message: string }> {
	const ids = [...new Set(wanted)].slice(0, GALLERY_LIMITS.pictures + 1);
	if (ids.length > GALLERY_LIMITS.pictures)
		return { ok: false, message: `A gallery can hold up to ${GALLERY_LIMITS.pictures} pictures.` };
	const g = await getGallery(db, id);
	if (!g || g.status !== 'active')
		return { ok: false, message: 'That gallery is not there any more.' };
	const found = await getMediaMany(db, ids);
	const ready = ids.filter((i) => {
		const m = found.get(i);
		return m && !isVideo(m) && isPublicReady(m);
	});
	const at = now.toISOString();
	const stmts = [
		db.prepare(`DELETE FROM gallery_items WHERE gallery_id = ?`).bind(id),
		...ready.map((m, n) =>
			db
				.prepare(
					`INSERT INTO gallery_items (gallery_id, media_id, position, added_at) VALUES (?, ?, ?, ?)`
				)
				.bind(id, m, n, at)
		),
		db.prepare(`UPDATE galleries SET updated_at = ?, updated_by = ? WHERE id = ?`).bind(at, by, id)
	];
	await db.batch(stmts);
	await audit(db, by, 'gallery.pictures', { id, count: ready.length });
	return { ok: true, added: ready.length, skipped: ids.length - ready.length };
}

// ---- downloads ----

/** Counts one download (a picture or the whole set). A number, never who. */
export async function countDownload(db: D1Database, id: string): Promise<void> {
	await db.prepare(`UPDATE galleries SET downloads = downloads + 1 WHERE id = ?`).bind(id).run();
}

/** The largest stored size of a picture (location already stripped when it was stored). */
export const biggestSize = (m: Pick<Media, 'sizes'>) => Math.max(...m.sizes);

/** The file extension that matches what the picture's bytes are. */
export const extOf = (m: Pick<Media, 'mime'>) =>
	m.mime === 'image/png' ? 'png' : m.mime === 'image/webp' ? 'webp' : 'jpg';

export async function readPicture(bucket: R2Bucket, m: Media): Promise<Uint8Array | null> {
	const obj = await bucket.get(mediaKey(m.id, biggestSize(m)));
	return obj ? new Uint8Array(await obj.arrayBuffer()) : null;
}

/** One picture as a download. */
export async function pictureResponse(
	bucket: R2Bucket,
	gallery: Pick<Gallery, 'title'>,
	m: Media,
	n: number
): Promise<Response | null> {
	const bytes = await readPicture(bucket, m);
	if (!bytes) return null;
	return new Response(bytes as unknown as BodyInit, {
		headers: {
			'content-type': m.mime,
			'content-disposition': `attachment; filename="${downloadName(gallery.title, n, extOf(m))}"`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff',
			'x-robots-tag': 'noindex'
		}
	});
}

/** The whole gallery as one streamed ZIP. */
export function zipResponse(
	bucket: R2Bucket,
	gallery: Pick<Gallery, 'title'>,
	pictures: readonly Media[]
): Response {
	const entries: ZipEntry[] = pictures.map((m, i) => ({
		name: downloadName(gallery.title, i + 1, extOf(m)),
		read: () => readPicture(bucket, m)
	}));
	return new Response(zipStream(entries), {
		headers: {
			'content-type': 'application/zip',
			'content-disposition': `attachment; filename="${downloadName(gallery.title, 0, 'zip').replace('-00.zip', '.zip')}"`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff',
			'x-robots-tag': 'noindex'
		}
	});
}

// ---- links for someone outside the hub ----
//
// token = base64url(JSON [1, linkId, expiryUnixSeconds]) + "." + base64url(HMAC-SHA256(
//   LINK_SECRET, "gal1." + body + "." + salt))
// The salt is per link in D1 and never in the address; revoking a link (or archiving its
// gallery) makes it 404. The "gal1." domain keeps a gallery token from ever passing as a /go or
// calendar token. Verifying writes nothing.

const DOMAIN = 'gal1.';
const MAX_TOKEN = 300;
const enc = new TextEncoder();
const dec = new TextDecoder();

export type GalleryLink = {
	id: string;
	label: string;
	expiresAt: string;
	createdAt: string;
	revokedAt: string | null;
	live: boolean;
};

type LinkRow = {
	id: string;
	gallery_id: string;
	salt: string;
	label: string;
	expires_at: string;
	created_at: string;
	revoked_at: string | null;
};

async function sign(secret: string, body: string, salt: string): Promise<string> {
	const sig = await crypto.subtle.sign(
		'HMAC',
		await hmacKey(secret, 'sign'),
		enc.encode(`${DOMAIN}${body}.${salt}`)
	);
	return toB64(new Uint8Array(sig));
}

const safeEqual = (a: string, b: string) => {
	if (a.length !== b.length) return false;
	let d = 0;
	for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return d === 0;
};

/** Makes a link for a gallery; returns the address token (shown once, never stored). */
export async function createLink(
	db: D1Database,
	secret: string,
	galleryId: string,
	opts: { days?: number; label?: string },
	by: string,
	now = new Date()
): Promise<{ ok: true; token: string; expiresAt: string } | { ok: false; message: string }> {
	const g = await getGallery(db, galleryId);
	if (!g || g.status !== 'active')
		return { ok: false, message: 'That gallery is not there any more.' };
	const days = (LINK_DAYS as readonly number[]).includes(opts.days ?? 0)
		? (opts.days as LinkDays)
		: DEFAULT_LINK_DAYS;
	const live = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM gallery_links WHERE gallery_id = ? AND revoked_at IS NULL AND expires_at > ?`
		)
		.bind(galleryId, now.toISOString())
		.first<{ n: number }>();
	if ((live?.n ?? 0) >= GALLERY_LIMITS.links)
		return { ok: false, message: 'Turn some old links off before making another.' };
	const id = newId();
	const salt = toB64(crypto.getRandomValues(new Uint8Array(18)));
	const exp = new Date(now.getTime() + days * 86_400_000);
	const label = (opts.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
	await db
		.prepare(
			`INSERT INTO gallery_links (id, gallery_id, salt, label, expires_at, created_at, created_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(id, galleryId, salt, label, exp.toISOString(), now.toISOString(), by)
		.run();
	const body = toB64(enc.encode(JSON.stringify([1, id, Math.floor(exp.getTime() / 1000)])));
	await audit(db, by, 'gallery.link.create', { id: galleryId, link: id, days });
	return {
		ok: true,
		token: `${body}.${await sign(secret, body, salt)}`,
		expiresAt: exp.toISOString()
	};
}

export async function listLinks(
	db: D1Database,
	galleryId: string,
	now = new Date()
): Promise<GalleryLink[]> {
	const { results } = await db
		.prepare(
			`SELECT id, gallery_id, salt, label, expires_at, created_at, revoked_at
			 FROM gallery_links WHERE gallery_id = ? ORDER BY created_at DESC LIMIT 50`
		)
		.bind(galleryId)
		.all<LinkRow>();
	return results.map((r) => ({
		id: r.id,
		label: r.label,
		expiresAt: r.expires_at,
		createdAt: r.created_at,
		revokedAt: r.revoked_at,
		live: !r.revoked_at && r.expires_at > now.toISOString()
	}));
}

export async function revokeLink(
	db: D1Database,
	galleryId: string,
	linkId: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE gallery_links SET revoked_at = ? WHERE id = ? AND gallery_id = ? AND revoked_at IS NULL`
		)
		.bind(now.toISOString(), linkId, galleryId)
		.run();
	if (r.meta.changes) await audit(db, by, 'gallery.link.revoke', { id: galleryId, link: linkId });
	return r.meta.changes > 0;
}

/**
 * The gallery a link token opens, or null (bad shape, bad signature, revoked, expired, gallery
 * archived, LINK_SECRET unset). Reads only: nothing is written for any caller.
 */
export async function verifyLink(
	db: D1Database,
	secret: string | undefined,
	token: string,
	now = new Date()
): Promise<Gallery | null> {
	if (!secret || token.length > MAX_TOKEN) return null;
	const dot = token.indexOf('.');
	if (dot < 1 || token.indexOf('.', dot + 1) !== -1) return null;
	const body = token.slice(0, dot);
	const sigText = token.slice(dot + 1);
	const raw = fromB64(body);
	if (!raw || !fromB64(sigText)) return null;
	let parsed: unknown;
	try {
		parsed = JSON.parse(dec.decode(raw));
	} catch {
		return null;
	}
	if (!Array.isArray(parsed) || parsed.length !== 3 || parsed[0] !== 1) return null;
	const [, linkId, exp] = parsed as [number, unknown, unknown];
	if (typeof linkId !== 'string' || !/^[0-9a-f]{16}$/.test(linkId) || typeof exp !== 'number')
		return null;
	if (exp * 1000 <= now.getTime()) return null;
	const row = await db
		.prepare(
			`SELECT id, gallery_id, salt, label, expires_at, created_at, revoked_at FROM gallery_links WHERE id = ?`
		)
		.bind(linkId)
		.first<LinkRow>();
	if (!row || row.revoked_at || row.expires_at <= now.toISOString()) return null;
	if (!safeEqual(await sign(secret, body, row.salt), sigText)) return null;
	const g = await getGallery(db, row.gallery_id);
	return g && g.status === 'active' ? g : null;
}

/** Which of the viewer's teams a gallery is shared with, for a heading ("Shared with Creative"). */
export const sharedWithTeams = (g: Pick<Gallery, 'teams'>): TeamId[] => g.teams;

// ---- pictures as pages draw them ----

/** One picture as a page draws it: a small version for the grid, the biggest for the lightbox. */
export type Pic = {
	id: string;
	alt: string;
	caption: string;
	thumb: string;
	srcset: string;
	full: string;
	width: number;
	height: number;
};

export function toPic(m: Media): Pic {
	const i = mediaImage(m);
	return {
		id: m.id,
		alt: m.alt,
		caption: m.caption,
		thumb: i.src,
		srcset: i.srcset,
		full: mediaUrl(m.id, biggestSize(m)),
		width: m.width,
		height: m.height
	};
}

/** The first ready picture of each gallery (among its first four), for the list's cards. */
export async function coverPics(
	db: D1Database,
	galleryIds: readonly string[]
): Promise<Map<string, Pic>> {
	const out = new Map<string, Pic>();
	for (const [id, pics] of await coverSets(db, galleryIds)) if (pics[0]) out.set(id, pics[0]);
	return out;
}

/** Up to three ready pictures of each gallery (among its first four), for the list's mosaic
 *  covers. Same rules as `coverPics`: stills only, `isPublicReady` at read time. */
export async function coverSets(
	db: D1Database,
	galleryIds: readonly string[]
): Promise<Map<string, Pic[]>> {
	const out = new Map<string, Pic[]>();
	const ids = galleryIds.filter(isGalleryId).slice(0, 80);
	if (!ids.length) return out;
	const { results } = await db
		.prepare(
			`SELECT gallery_id, media_id FROM gallery_items
			 WHERE position < 4 AND gallery_id IN (${ids.map(() => '?').join(', ')})
			 ORDER BY gallery_id, position`
		)
		.bind(...ids)
		.all<{ gallery_id: string; media_id: string }>();
	const found = await getMediaMany(
		db,
		results.map((r) => r.media_id)
	);
	for (const r of results) {
		const m = found.get(r.media_id);
		if (!m || isVideo(m) || !isPublicReady(m)) continue;
		const set = out.get(r.gallery_id) ?? [];
		if (set.length < 3) out.set(r.gallery_id, [...set, toPic(m)]);
	}
	return out;
}
