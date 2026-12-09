// A Team news post's cover picture (docs/REFERENCE.md "Team news and email words"). The picture
// rule is Sunday prep's, reused and not copied: `mediaRowUsable` (`mediaUsable`) says a library
// picture is active, not held, and either public-ready or ticked "Nobody is in this picture" by a
// leader. It is checked on save (`checkCover`) and again every time a cover is drawn
// (`coverViews`), so a picture that loses its release or is held just stops showing. The media
// route serves a cover to signed-in people who may read that live post, through `isNewsCover`
// (mirrors `isPrepMedia`), never publicly. Emails show a cover only through `libraryHero`
// (email-hero.ts), which needs `isPublicReady`, because an email client cannot sign in.
import {
	ANNOUNCEMENT_KIND,
	coverId,
	fitsReader,
	readAnnouncementMeta
} from '#lib/announcements.js';
import type { NewsItem, Reader } from '#lib/announcements.js';
import { listDocuments } from './documents.js';
import { getMedia, getMediaMany, isVideo, mediaUrl, type Media } from './media.js';
import { mediaRowUsable, prepChoices } from './prep.js';

/** What a page needs to draw a cover: the address, the picture's own words (may be empty) and its shape. */
export interface CoverView {
	src: string;
	alt: string;
	width: number;
	height: number;
}

export const COVER_PROBLEM_WORDS = {
	missing: 'That picture is not in the library any more. Pick another, or take the cover off.',
	people:
		'That picture has no release on file. Tick "Nobody is in this picture" if that is true, or pick another.',
	video: 'A cover has to be a picture, not a clip.'
} as const;

/**
 * Words for the editor when a cover cannot be saved, or null when it is fine (no cover is fine).
 * The same rule as Sunday prep's artwork: not held, and public-ready or ticked "nobody is in it".
 */
export async function checkCover(
	db: D1Database,
	cover: string,
	noPeople: boolean
): Promise<{ field: 'cover'; message: string } | null> {
	if (!cover) return null;
	const id = coverId(cover);
	const m = id ? await getMedia(db, id) : null;
	if (!m || m.status !== 'active') return { field: 'cover', message: COVER_PROBLEM_WORDS.missing };
	if (isVideo(m)) return { field: 'cover', message: COVER_PROBLEM_WORDS.video };
	if (!mediaRowUsable(m, noPeople, { imageOnly: true }))
		return { field: 'cover', message: COVER_PROBLEM_WORDS.people };
	return null;
}

/** The library pictures a leader may pick from (the Sunday prep list, pictures only). */
export const coverChoices = (db: D1Database, mayOpenLibrary: boolean) =>
	prepChoices(db, 'image', mayOpenLibrary);

/** The largest size up to 1600px wide, else the biggest there is. */
function srcOf(m: Media): string {
	const sizes = [...m.sizes].sort((a, b) => a - b);
	const w = [...sizes].reverse().find((n) => n <= 1600) ?? sizes[0] ?? 0;
	return mediaUrl(m.id, w);
}

const viewOf = (m: Media): CoverView => ({
	src: srcOf(m),
	alt: m.alt,
	width: m.width,
	height: m.height
});

/**
 * The drawable cover of each item that has one and still passes the rule, by slug. One query for
 * all the pictures. An item whose picture is gone, held or no longer released is simply absent.
 */
export async function coverViews(
	db: D1Database,
	items: readonly Pick<NewsItem, 'slug' | 'cover' | 'coverNoPeople'>[]
): Promise<Map<string, CoverView>> {
	const out = new Map<string, CoverView>();
	const withCover = items.filter((n) => coverId(n.cover));
	if (!withCover.length) return out;
	const media = await getMediaMany(
		db,
		withCover.map((n) => coverId(n.cover)!)
	);
	for (const n of withCover) {
		const m = media.get(coverId(n.cover)!);
		if (m && mediaRowUsable(m, n.coverNoPeople, { imageOnly: true })) out.set(n.slug, viewOf(m));
	}
	return out;
}

/**
 * True when this library item is the cover of a LIVE team news post the reader may read, and the
 * picture still passes the rule. The media route serves it to signed-in readers only; an archived
 * or unpublished post, a post for another audience and a picture that lost its release all say no.
 */
export async function isNewsCover(
	db: D1Database,
	mediaId: string,
	readerOf: Reader | (() => Promise<Reader>)
): Promise<boolean> {
	const ref = `media:${mediaId}`;
	const docs = await listDocuments(db, ANNOUNCEMENT_KIND);
	let noPeople: boolean | null = null;
	let reader: Reader | null = typeof readerOf === 'function' ? null : readerOf;
	for (const d of docs) {
		if (d.status !== 'published' || !d.published) continue;
		const m = readAnnouncementMeta(d.published.meta);
		if (m.cover !== ref) continue;
		// The reader's jobs are looked up only when some live post really uses this picture.
		reader ??= await (readerOf as () => Promise<Reader>)();
		if (!fitsReader(m.audience, reader)) continue;
		noPeople = !!m.coverNoPeople || noPeople === true;
	}
	if (noPeople === null) return false;
	const media = await getMedia(db, mediaId);
	return !!media && mediaRowUsable(media, noPeople, { imageOnly: true });
}
