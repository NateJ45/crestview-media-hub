// Block videos are stored as `media:<id>`, the same form as photos, and pass the same gate:
// a page may show one only when the library says it is public ready. The loader resolves each
// ref with the library's own resolveVideo (src/lib/server/media.ts) into page data
// `libraryVideos`; an unknown, unreleased or non-video id is null, so the hero plays its
// stills instead and never draws a broken player. Photo slots ignore videos on purpose.
import type { PublicVideo } from '#lib/server/media.js';
import { isMediaRef } from './photos';

export type { PublicVideo };

/** Ready library videos by id, as loadPage resolved them. */
export type LibraryVideos = Record<string, PublicVideo | null>;

/** The video for a ref out of what loadPage put in `library`; everything else is null. */
export function pickVideo(
	ref: string | null | undefined,
	library?: LibraryVideos | null
): PublicVideo | null {
	if (!ref || !isMediaRef(ref) || !library) return null;
	const id = ref.slice('media:'.length);
	return Object.hasOwn(library, id) ? (library[id] ?? null) : null;
}
