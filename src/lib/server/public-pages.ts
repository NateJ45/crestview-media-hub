// The one entry point for a public page's blocks. A page is a `documents` row (kind `page`,
// slug = the page slug) whose published `meta` is the whole PageMeta ({ seo, blocks }) and
// whose body is empty. Readers only ever see the published copy, checked with
// validatePageMeta; a missing, invalid or unreadable page falls back to the code default
// (src/lib/content/pages), so a bad row or D1 being down never breaks or empties a page.
import { validatePageMeta } from '#lib/blocks/validate.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { defaultPage, PAGE_INFO, PAGE_SLUGS, type PageSlug } from '#lib/content/pages/index.js';
import { createDocument, getBySlug, getPublished, publish } from './documents';
import { getMedia, isPublicReady, mediaImage } from './media';
import { pendingSchedules } from './page-schedule';

export const PAGE_KIND = 'page';
/** Who the first copy of a page is credited to. */
export const IMPORT_BY = 'Import';

/** A page's own share picture, only when the library says it may be shown publicly. */
export type ShareImage = { src: string; width: number; height: number; alt: string };

export type LoadedPage = {
	meta: PageMeta;
	source: 'document' | 'code';
	shareImage: ShareImage | null;
};

async function shareImageFor(db: D1Database, ref: string | null): Promise<ShareImage | null> {
	if (!ref?.startsWith('media:')) return null;
	try {
		const m = await getMedia(db, ref.slice('media:'.length));
		if (!m || !isPublicReady(m)) return null;
		const img = mediaImage(m);
		return { src: img.src, width: img.width, height: img.height, alt: img.alt };
	} catch {
		return null;
	}
}

export async function loadPage(db: D1Database | undefined, slug: PageSlug): Promise<LoadedPage> {
	const fallback = (): LoadedPage => ({
		meta: defaultPage(slug),
		source: 'code',
		shareImage: null
	});
	if (!db) return fallback();
	try {
		const live = await getPublished(db, PAGE_KIND, slug);
		if (!live) return fallback();
		const checked = validatePageMeta(live.meta);
		if (!checked.ok) {
			console.error(`public page "${slug}": stored copy not shown`, checked.problems.slice(0, 10));
			return fallback();
		}
		const meta = checked.meta;
		return { meta, source: 'document', shareImage: await shareImageFor(db, meta.seo.image) };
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
	const checked = d && d.status !== 'archived' ? validatePageMeta(d.meta) : null;
	if (!checked?.ok) return { ...(await loadPage(db, slug)), saved: false };
	const meta = checked.meta;
	return {
		meta,
		source: 'document',
		shareImage: await shareImageFor(db, meta.seo.image),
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
};

/** The eight pages and where each stands, for /admin/pages. */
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
				scheduledAt: (d && plans.get(d.id)?.publishAt) || null
			};
		})
	);
}

/**
 * "Copy today's words in": makes and publishes a page document from the code default for
 * every page that has none, credited to Import. Never touches a page that already has a
 * document (draft, published or archived). `allowed` says which slugs this person may publish.
 */
export async function seedPages(
	db: D1Database,
	allowed: (slug: PageSlug) => boolean,
	now = new Date()
): Promise<{ made: PageSlug[]; skipped: PageSlug[] }> {
	const made: PageSlug[] = [];
	const skipped: PageSlug[] = [];
	for (const slug of PAGE_SLUGS) {
		if (await getBySlug(db, PAGE_KIND, slug)) continue;
		if (!allowed(slug)) {
			skipped.push(slug);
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
	return { made, skipped };
}
