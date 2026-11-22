// Block photos are stored as `media:<id>`, where id is the photo's stem (the same ids
// scripts/media-import.mjs gives the media library). For now a ref resolves to the static
// copy in static/photos (photos.ts), so the pages render exactly as before. This is the one
// seam for switching to the library's /media/<id>/<width>.jpg files later: change
// resolvePhoto (and photoSrc for the src and srcset) and every block follows.
import { photos, type Photo } from '#lib/content/photos.js';

const byStem = new Map<string, Photo>(Object.values(photos).map((p) => [p.stem, p]));

/** The ref a block stores for a photo. */
export const mediaRef = (p: Photo | undefined): string | null => (p ? `media:${p.stem}` : null);

/** Is this a well-formed ref (not whether the picture exists)? */
export const isMediaRef = (v: unknown): v is string =>
	typeof v === 'string' && /^media:[a-z0-9][a-z0-9-]*$/.test(v);

/** The photo for a ref, or undefined (no ref, or not a known picture): a drawn panel shows. */
export function resolvePhoto(ref: string | null | undefined): Photo | undefined {
	if (!ref || !isMediaRef(ref)) return undefined;
	return byStem.get(ref.slice('media:'.length));
}

/** The ids a ref list could name today, for the editor's picker. */
export const knownPhotoIds = (): string[] => [...byStem.keys()];
