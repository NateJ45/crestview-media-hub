// The one entry point for a public page's blocks. A page is a `documents` row (kind `page`,
// slug = the page slug) whose published `meta` is the whole PageMeta ({ seo, blocks }) and
// whose body is empty. Readers only ever see the published copy, checked with
// validatePageMeta; a missing, invalid or unreadable page falls back to the code default
// (src/lib/content/pages), so a bad row or D1 being down never breaks or empties a page.
//
// A row no person has touched is only a copy of an older code default, so it counts as
// absent: otherwise it would hide every later change to the defaults. "Touched" comes from the
// history (document_revisions), which every save, restore and publish in the app writes; a
// copy made by Import, or written straight into the database, has no such entry.
import { closingDefaults } from '#lib/blocks/closing.js';
import { mediaRefs, photoRefs, videoRefs } from '#lib/blocks/edit.js';
import { builtInFromLibrary, isBuiltInPhoto, type LibraryPhotos } from '#lib/blocks/photos.js';
import type { LibraryVideos } from '#lib/blocks/videos.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { defaultPage, PAGE_INFO, PAGE_SLUGS, type PageSlug } from '#lib/content/pages/index.js';
import { createDocument, getBySlug, publish, saveDraft, type Doc } from './documents';
import {
	getMediaMany,
	isPublicReady,
	isVideo,
	mediaImage,
	OWN_POSTER,
	resolveVideo,
	type Media
} from './media';
import { withJobWording } from './job-wording';
import { pendingSchedules } from './page-schedule';

export const PAGE_KIND = 'page';
/** Who the first copy of a page is credited to. */
export const IMPORT_BY = 'Import';

/** Whether a person has saved or restored the page (`working`) or published it (`live`). */
export async function personTouched(
	db: D1Database,
	documentId: string
): Promise<{ working: boolean; live: boolean }> {
	const r = await db
		.prepare(
			`SELECT SUM(action IN ('create', 'save', 'restore', 'publish')) AS working,
			 SUM(action = 'publish') AS live
			 FROM document_revisions WHERE document_id = ? AND edited_by <> ?`
		)
		.bind(documentId, IMPORT_BY)
		.first<{ working: number | null; live: number | null }>();
	return { working: !!r?.working, live: !!r?.live };
}

/** The published copy visitors are shown, or null when the code default stands in. */
export async function publishedPage(db: D1Database, slug: PageSlug) {
	const d = await getBySlug(db, PAGE_KIND, slug);
	if (d?.status !== 'published' || !d.published) return null;
	return (await personTouched(db, d.id)).live ? d.published : null;
}

/** An Import copy nobody has worked on that no longer matches today's code default. */
export async function isStale(db: D1Database, d: Doc, slug: PageSlug): Promise<boolean> {
	if (d.status === 'archived' || (await personTouched(db, d.id)).working) return false;
	const today = JSON.stringify(defaultPage(slug));
	return JSON.stringify(d.meta) !== today || JSON.stringify(d.published?.meta) !== today;
}

/**
 * Brings such a copy up to today's code default, working and live, still credited to Import.
 * Visitors already see the default for it, so nothing changes for them. A page a person has
 * worked on is left alone. Returns whether it wrote.
 */
export async function refreshSeed(
	db: D1Database,
	slug: PageSlug,
	now = new Date()
): Promise<boolean> {
	const d = await getBySlug(db, PAGE_KIND, slug);
	if (!d || !(await isStale(db, d, slug))) return false;
	const info = PAGE_INFO.find((p) => p.slug === slug)!;
	const saved = await saveDraft(
		db,
		d.id,
		{ title: info.label, body: '', meta: defaultPage(slug), note: "Brought up to today's words" },
		IMPORT_BY,
		now
	);
	if (!saved.ok) throw new Error(`could not refresh ${slug}: ${saved.problem}`);
	await publish(db, d.id, IMPORT_BY, "Brought up to today's words", now);
	return true;
}

/** A page's own share picture, only when the library says it may be shown publicly. */
export type ShareImage = { src: string; width: number; height: number; alt: string };

export type LoadedPage = {
	meta: PageMeta;
	source: 'document' | 'code';
	shareImage: ShareImage | null;
	/** Library pictures the blocks name (the hub's own six included), for resolvePhoto. */
	libraryPhotos: LibraryPhotos;
	/** Ready library videos the blocks name (the reel hero), for resolveVideo. */
	libraryVideos: LibraryVideos;
};

/** Library ids a page names: pictures, clips and its share picture. */
function pageMediaIds(meta: PageMeta): string[] {
	const refs = [
		...photoRefs({ ...meta, seo: { ...meta.seo, image: null } }),
		...mediaRefs(meta),
		...closingDefaults(meta),
		...videoRefs(meta)
	].map(({ ref }) => ref);
	if (meta.seo.image) refs.push(meta.seo.image);
	return [
		...new Set(refs.filter((r) => r.startsWith('media:')).map((r) => r.slice('media:'.length)))
	];
}

/**
 * Everything a page names from the library, read at once: one getMediaMany for the page's ids,
 * then one for the library pictures its videos use as posters. It was a getMedia per id, one
 * after another, which made the home page take seconds (docs/PERFORMANCE.md).
 */
export async function pageMedia(db: D1Database, meta: PageMeta): Promise<Map<string, Media>> {
	const known = await getMediaMany(db, pageMediaIds(meta));
	const posters = [...known.values()]
		.filter((m) => isVideo(m) && m.poster && m.poster !== OWN_POSTER && !known.has(m.poster))
		.map((m) => m.poster!);
	if (posters.length) for (const [id, m] of await getMediaMany(db, posters)) known.set(id, m);
	return known;
}

async function shareImageFor(
	db: D1Database,
	ref: string | null,
	known?: Map<string, Media>
): Promise<ShareImage | null> {
	if (!ref?.startsWith('media:')) return null;
	try {
		const id = ref.slice('media:'.length);
		const m = known ? (known.get(id) ?? null) : ((await getMediaMany(db, [id])).get(id) ?? null);
		if (!m || isVideo(m) || !isPublicReady(m)) return null;
		const img = mediaImage(m);
		return { src: img.src, width: img.width, height: img.height, alt: img.alt };
	} catch {
		return null;
	}
}

/**
 * Every library picture the blocks name, kept only when isPublicReady, as resolvePhoto wants
 * it (src and srcset from /media/<id>/<width>.jpg). A missing or unreleased picture is left
 * out, so its slot draws the panel, never a broken image. The hub's own six photos come from
 * the library too (builtInFromLibrary keeps them drawn exactly as before); one that is in the
 * library but not ready maps to null (a panel), and only when the library has no row for it
 * or cannot be read does its static copy show.
 */
export async function libraryPhotosFor(
	db: D1Database,
	meta: PageMeta,
	known?: Map<string, Media>
): Promise<LibraryPhotos> {
	const ids = [
		...new Set(
			[
				...photoRefs({ ...meta, seo: { ...meta.seo, image: null } }),
				...mediaRefs(meta),
				...closingDefaults(meta)
			].map(({ ref }) => ref.slice('media:'.length))
		)
	];
	const out: LibraryPhotos = {};
	let lib: Map<string, Media>;
	try {
		lib = known ?? (await getMediaMany(db, ids));
	} catch {
		return out; // the library cannot be read: built-in photos show their static copies
	}
	for (const id of ids) {
		try {
			const m = lib.get(id) ?? null;
			if (isBuiltInPhoto(id)) {
				if (!m) continue;
				if (isVideo(m) || !isPublicReady(m)) {
					out[id] = null;
					continue;
				}
				const img = mediaImage(m);
				const own = builtInFromLibrary(id, { ...img, focalX: m.focalX, focalY: m.focalY });
				if (own) out[id] = own;
				continue;
			}
			if (!m || isVideo(m) || !isPublicReady(m)) continue;
			const img = mediaImage(m);
			out[id] = {
				stem: id,
				alt: img.alt,
				width: img.width,
				height: img.height,
				src: img.src,
				srcset: img.srcset,
				position: img.objectPosition
			};
		} catch {
			/* left out: the slot draws its panel */
		}
	}
	return out;
}

/**
 * Every library video the blocks name, through the library's resolveVideo (public ready, a
 * real video, never throws). A ref that resolves to null is left out: the hero plays its stills.
 */
export async function libraryVideosFor(
	db: D1Database,
	meta: PageMeta,
	known?: Map<string, Media>
): Promise<LibraryVideos> {
	// A moments item may be a video as well as a photo: a photo ref resolves to null here.
	const refs = [
		...new Set(
			[...videoRefs(meta), ...mediaRefs(meta), ...closingDefaults(meta)].map(({ ref }) => ref)
		)
	];
	const out: LibraryVideos = {};
	let lib = known;
	if (!lib) {
		try {
			lib = await pageMedia(db, meta);
		} catch {
			return out; // resolveVideo never throws either: the hero plays its stills
		}
	}
	for (const ref of refs) {
		const v = await resolveVideo(db, ref, lib);
		if (v) out[ref.slice('media:'.length)] = v;
	}
	return out;
}

/** The page's share picture, pictures and clips from one library read. */
async function libraryFor(
	db: D1Database,
	meta: PageMeta
): Promise<Pick<LoadedPage, 'shareImage' | 'libraryPhotos' | 'libraryVideos'>> {
	let known: Map<string, Media> | undefined;
	try {
		known = await pageMedia(db, meta);
	} catch {
		known = undefined; // each part reads and falls back on its own, as before
	}
	const [shareImage, libraryPhotos, libraryVideos] = await Promise.all([
		shareImageFor(db, meta.seo.image, known),
		libraryPhotosFor(db, meta, known),
		libraryVideosFor(db, meta, known)
	]);
	return { shareImage, libraryPhotos, libraryVideos };
}

export async function loadPage(db: D1Database | undefined, slug: PageSlug): Promise<LoadedPage> {
	const fallback = (): LoadedPage => ({
		meta: defaultPage(slug),
		source: 'code',
		shareImage: null,
		libraryPhotos: {},
		libraryVideos: {}
	});
	// The code default still shows library pictures and clips it names (the Creative team's
	// exist only there), so a page looks right as soon as they are imported, before anyone has
	// copied the page's words in. Any trouble reading the library leaves the plain fallback.
	const fromCode = async (): Promise<LoadedPage> => {
		const base = fallback();
		try {
			base.meta = await withJobWording(db!, base.meta);
			return { ...base, ...(await libraryFor(db!, base.meta)) };
		} catch {
			return base;
		}
	};
	if (!db) return fallback();
	try {
		const live = await publishedPage(db, slug);
		if (!live) return await fromCode();
		const checked = validatePageMeta(live.meta);
		if (!checked.ok) {
			console.error(`public page "${slug}": stored copy not shown`, checked.problems.slice(0, 10));
			return await fromCode();
		}
		// A published job document beats the job text inside the page's blocks (job-wording.ts).
		const meta = await withJobWording(db, checked.meta);
		return { meta, source: 'document', ...(await libraryFor(db, meta)) };
	} catch (e) {
		console.error(`public page "${slug}": could not read the stored copy`, e);
		return fallback();
	}
}

/**
 * The saved working copy, for the editor's preview only (/preview/<slug>, pages.edit): never
 * for visitors. Falls back to the live loader's rules when there is no valid working copy.
 */
export async function loadWorkingPage(
	db: D1Database,
	slug: PageSlug
): Promise<LoadedPage & { saved: boolean }> {
	const d = await getBySlug(db, PAGE_KIND, slug);
	// An untouched Import copy is not anyone's working copy: preview what visitors see.
	const worked = d && d.status !== 'archived' && (await personTouched(db, d.id)).working;
	const checked = worked ? validatePageMeta(d.meta) : null;
	if (!d || !checked?.ok) return { ...(await loadPage(db, slug)), saved: false };
	const meta = await withJobWording(db, checked.meta);
	return {
		meta,
		source: 'document',
		...(await libraryFor(db, meta)),
		saved: true
	};
}

export type PageRow = {
	slug: PageSlug;
	label: string;
	path: string;
	status: 'missing' | 'draft' | 'published' | 'archived';
	editedBy: string | null;
	editedAt: string | null;
	/** Published, with saved changes that are not live yet. */
	hasChanges: boolean;
	/** When a planned publish goes live (UTC), if one is pending. */
	scheduledAt: string | null;
	/** An untouched copy of older words, which "Copy today's words in" would refresh. */
	stale: boolean;
};

/** The public pages and where each stands, for /admin/pages. */
export async function listPages(db: D1Database): Promise<PageRow[]> {
	const plans = await pendingSchedules(db);
	return Promise.all(
		PAGE_INFO.map(async (p) => {
			const d = await getBySlug(db, PAGE_KIND, p.slug);
			return {
				...p,
				status: d ? d.status : 'missing',
				editedBy: d?.updatedBy ?? null,
				editedAt: d?.updatedAt ?? null,
				hasChanges: d?.hasChanges ?? false,
				scheduledAt: (d && plans.get(d.id)?.publishAt) || null,
				stale: !!d && (await isStale(db, d, p.slug))
			};
		})
	);
}

/**
 * "Copy today's words in": makes and publishes a page document from the code default for
 * every page that has none, and brings an untouched Import copy of older words up to date,
 * credited to Import. Never overwrites a page a person has saved or published, or an
 * archived one. `allowed` says which slugs this person may publish.
 */
export async function seedPages(
	db: D1Database,
	allowed: (slug: PageSlug) => boolean,
	now = new Date()
): Promise<{ made: PageSlug[]; refreshed: PageSlug[]; skipped: PageSlug[] }> {
	const made: PageSlug[] = [];
	const refreshed: PageSlug[] = [];
	const skipped: PageSlug[] = [];
	for (const slug of PAGE_SLUGS) {
		const have = await getBySlug(db, PAGE_KIND, slug);
		if (have && !(await isStale(db, have, slug))) continue;
		if (!allowed(slug)) {
			skipped.push(slug);
			continue;
		}
		if (have) {
			if (await refreshSeed(db, slug, now)) refreshed.push(slug);
			continue;
		}
		const meta = defaultPage(slug);
		const info = PAGE_INFO.find((p) => p.slug === slug)!;
		const r = await createDocument(
			db,
			{ kind: PAGE_KIND, slug, title: info.label, body: '', meta },
			IMPORT_BY,
			now
		);
		if (!r.ok) throw new Error(`could not copy in ${slug}: ${r.problem}`);
		await publish(db, r.doc.id, IMPORT_BY, "Today's words copied in", now);
		made.push(slug);
	}
	return { made, refreshed, skipped };
}
