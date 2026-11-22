// Block photos are stored as `media:<id>`, where id is the photo's stem (the same ids
// scripts/media-import.mjs gives the media library). For now a ref resolves to the static
// copy in static/photos (photos.ts), so the pages render exactly as before. This is the one
// seam: any other ref is looked up in the page's ready library pictures (page data
// `libraryPhotos`, filled by loadPage), served from /media/<id>/<width>.jpg.
import { photos, type Photo } from '#lib/content/photos.js';

const byStem = new Map<string, Photo>(Object.values(photos).map((p) => [p.stem, p]));

/** The ref a block stores for a photo. */
export const mediaRef = (p: Photo | undefined): string | null => (p ? `media:${p.stem}` : null);

/** Is this a well-formed ref (not whether the picture exists)? */
export const isMediaRef = (v: unknown): v is string =>
	typeof v === 'string' && /^media:[a-z0-9][a-z0-9-]*$/.test(v);

/** Library pictures a page may show, by id (loadPage fills it with public-ready ones only). */
export type LibraryPhotos = Record<string, Photo>;

/**
 * The photo for a ref: one of the hub's own photos (unchanged static output), else a ready
 * library picture from `library` (page data `libraryPhotos`), else undefined: a drawn panel.
 */
export function resolvePhoto(
	ref: string | null | undefined,
	library?: LibraryPhotos | null
): Photo | undefined {
	if (!ref || !isMediaRef(ref)) return undefined;
	const id = ref.slice('media:'.length);
	return byStem.get(id) ?? (library && Object.hasOwn(library, id) ? library[id] : undefined);
}

/** Is this id one of the hub's own photos in static/photos? */
export const isBuiltInPhoto = (id: string) => byStem.has(id);

/** The ids a ref list could name today, for the editor's picker. */
export const knownPhotoIds = (): string[] => [...byStem.keys()];
