// Block photos are stored as `media:<id>`. Every picture, the hub's own six included, comes
// from the media library: loadPage fills page data `libraryPhotos` with the pictures its
// blocks name, served from /media/<id>/<width>.jpg. The six built-in photos (photos.ts) are
// the same pictures under their stem as id (scripts/media-import.mjs); their copies in
// static/photos are only the fallback when the library cannot be read (no D1, a read error,
// the code-default page, a library without them).
import { photos, type Photo } from '#lib/content/photos.js';

const byStem = new Map<string, Photo>(Object.values(photos).map((p) => [p.stem, p]));

/** The ref a block stores for a photo. */
export const mediaRef = (p: Photo | undefined): string | null => (p ? `media:${p.stem}` : null);

/** Is this a well-formed ref (not whether the picture exists)? */
export const isMediaRef = (v: unknown): v is string =>
	typeof v === 'string' && /^media:[a-z0-9][a-z0-9-]*$/.test(v);

/**
 * Library pictures a page may show, by id (loadPage fills it with public-ready ones only).
 * A built-in id mapped to `null` is in the library but not ready (archived, release taken
 * off): its slot draws the panel, never the static copy.
 */
export type LibraryPhotos = Record<string, Photo | null>;

/**
 * The photo for a ref: what the page loaded from the library (`library`, page data
 * `libraryPhotos`) when it has the id, else the static copy of one of the hub's own photos,
 * else undefined: a drawn panel.
 */
export function resolvePhoto(
	ref: string | null | undefined,
	library?: LibraryPhotos | null
): Photo | undefined {
	if (!ref || !isMediaRef(ref)) return undefined;
	const id = ref.slice('media:'.length);
	if (library && Object.hasOwn(library, id)) return library[id] ?? undefined;
	return byStem.get(id);
}

/**
 * A built-in photo as the library serves it, drawn exactly as the static copy was: the same
 * display size (width and height attributes unchanged) and no inline focal point while it is
 * the centre, so a renderer's own crop (the hero's 50% 30%) still applies. Alt text, the files
 * and a moved focal point come from the library.
 */
export function builtInFromLibrary(
	id: string,
	lib: { alt: string; src: string; srcset: string; focalX: number; focalY: number }
): Photo | undefined {
	const own = byStem.get(id);
	if (!own) return undefined;
	const centred = lib.focalX === 0.5 && lib.focalY === 0.5;
	return {
		...own,
		alt: lib.alt,
		src: lib.src,
		srcset: lib.srcset,
		...(centred
			? {}
			: { position: `${Math.round(lib.focalX * 100)}% ${Math.round(lib.focalY * 100)}%` })
	};
}

/** Is this id one of the hub's own photos (fallback copies in static/photos)? */
export const isBuiltInPhoto = (id: string) => byStem.has(id);

/** The ids a ref list could name today, for the editor's picker. */
export const knownPhotoIds = (): string[] => [...byStem.keys()];
