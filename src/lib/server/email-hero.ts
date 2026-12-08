// The picture across the top of a hub email (docs/DESIGN.md "Emails"). Each kind has its own
// approved photograph from the media library, shown only while it is `isPublicReady` (release on
// file, who approved it, not held) and served by the hub's own /media route; when the library copy
// is not ready, the same picture's static copy (static/photos, approved with releases in hand)
// stands in. Never a video, never a picture of a named person, never anything a leader typed.
// Sign-in and enquiry emails have no picture: they are about one code or one person.
import { photos, type Photo } from '#lib/content/photos.js';
import { type HeroPicture } from './email-kit.js';
import { getMedia, isPublicReady, isVideo, mediaUrl } from './media.js';

export type HeroKind = 'friday' | 'wednesday' | 'monthly' | 'shoot-week';

/** Which approved photo leads each email. */
export const HERO_FOR: Record<HeroKind, Photo> = {
	friday: photos.sound,
	wednesday: photos.hero,
	monthly: photos.visitor,
	'shoot-week': photos.christmasEve
};

/** The static copy: always approved, 1200px wide. */
export const staticHero = (origin: string, p: Photo): HeroPicture => ({
	src: `${origin}/photos/${p.stem}-1200.jpg`,
	alt: p.alt,
	width: p.width,
	height: p.height
});

/** A library picture, only while it is public-ready; else null. Never throws. */
export async function libraryHero(
	db: D1Database,
	origin: string,
	id: string
): Promise<HeroPicture | null> {
	if (!origin || !id) return null;
	try {
		const m = await getMedia(db, id);
		if (m && !isVideo(m) && isPublicReady(m) && m.width > 0 && m.height > 0) {
			// The largest web size up to 1200px: twice the 600px the email shows it at.
			const w = [...m.sizes].filter((n) => n <= 1200).sort((a, b) => b - a)[0];
			if (w)
				return {
					src: `${origin}${mediaUrl(m.id, w)}`,
					alt: m.alt,
					width: m.width,
					height: m.height
				};
		}
	} catch (e) {
		console.error('[mail] hero not read', (e as Error).name);
	}
	return null;
}

/** The hero for one kind, or null with no hub address. Never throws. */
export async function emailHero(
	db: D1Database,
	origin: string,
	kind: HeroKind
): Promise<HeroPicture | null> {
	if (!origin) return null;
	const p = HERO_FOR[kind];
	return (await libraryHero(db, origin, p.stem)) ?? staticHero(origin, p);
}
