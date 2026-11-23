// Block videos are stored as `media:<id>`, the same form as photos, and pass the same gate:
// a page may show one only when the library says it is public ready (active, described, a
// release on file with who approved it). loadPage fills page data `libraryVideos` with the
// ready ones (libraryVideosFor); an unknown, unreleased or non-video id resolves to null, so
// the hero plays its pictures instead and never draws a broken player.
import { isMediaRef } from './photos';

/** A video the page may play, served from the media library. */
export type Video = { id: string; src: string; type: 'video/mp4' };

/** Ready library videos by id, as loadPage found them. */
export type LibraryVideos = Record<string, Video | null>;

/** Where the media library serves a video from (next to /media/<id>/<width>.jpg). */
export const mediaVideoUrl = (id: string) => `/media/${id}/video.mp4`;

/** The video for a ref: only one loadPage put in `library`; everything else is null. */
export function resolveVideo(
	ref: string | null | undefined,
	library?: LibraryVideos | null
): Video | null {
	if (!ref || !isMediaRef(ref) || !library) return null;
	const id = ref.slice('media:'.length);
	return Object.hasOwn(library, id) ? (library[id] ?? null) : null;
}
