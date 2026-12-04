// The faces beside the leaders' names on the public pages ("Who to look for", the questions
// block's `faces`). Hub settings holds first name to `media:<id>`; this turns that into pictures
// a public page may show: a real, public-ready library photo (release ticked, who approved it,
// no under-18 hold). Anything else is left out, so the slot draws its panel. Never throws.
import type { Photo } from '#lib/content/photos.js';
import { getMediaMany, isPublicReady, isVideo, mediaImage } from './media';

export type LeaderFaces = Record<string, Photo>;

export async function leaderFaces(
	db: D1Database | undefined,
	photos: Record<string, string>
): Promise<LeaderFaces> {
	const pairs = Object.entries(photos).filter(([, ref]) => ref.startsWith('media:'));
	if (!db || !pairs.length) return {};
	try {
		const lib = await getMediaMany(
			db,
			pairs.map(([, ref]) => ref.slice('media:'.length))
		);
		const out: LeaderFaces = {};
		for (const [name, ref] of pairs) {
			const m = lib.get(ref.slice('media:'.length));
			if (!m || isVideo(m) || !isPublicReady(m)) continue;
			const img = mediaImage(m);
			out[name] = {
				stem: m.id,
				alt: img.alt,
				width: img.width,
				height: img.height,
				src: img.src,
				srcset: img.srcset,
				position: img.objectPosition
			};
		}
		return out;
	} catch {
		return {};
	}
}
