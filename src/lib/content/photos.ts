// Real photos for the hub. Approved by Jess with releases in hand (2026-11-21).
// Web copies live in static/photos as <stem>-1200.jpg and <stem>-2400.jpg; the
// originals stay on G: (04 Exports/Crestview/2026/2026-11-21 Media hub photos).
// The job photos show the worship each job serves, not the booth, so captions
// must never say "our team at work". Slots with no photo yet keep placeholders.

/**
 * A picture a slot can show. The hub's own photos have only stem, alt and size (served from
 * static/photos). A media library picture (resolvePhoto with the library map) also carries its
 * own src, srcset from /media/<id>/<width>.jpg and the focal point as `position`.
 */
export type Photo = {
	stem: string;
	alt: string;
	width: number;
	height: number;
	src?: string;
	srcset?: string;
	position?: string;
};

const photo = (stem: string, alt: string, wide = false): Photo => ({
	stem,
	alt,
	width: 1200,
	height: wide ? 676 : 800
});

export const photos = {
	hero: photo(
		'1-home-hero-sanctuary',
		"Crestview's sanctuary from the back, cross and stained glass above the choir"
	),
	sound: photo('2-sound-desk-worship-leader', 'A worship leader singing into a handheld mic', true),
	pp: photo('3-propresenter-call-to-worship', '"Call to Worship" on the big screen above the band'),
	stream: photo('4-livestream-communion', 'The pastor leading communion at the table'),
	visitor: photo('6-visitor-welcome', 'People chatting in their seats before a service'),
	christmasEve: photo(
		'8-christmas-eve-balcony',
		'A packed, candle-dim sanctuary on Christmas Eve',
		true
	)
} satisfies Record<string, Photo>;

export const photoSrc = (p: Photo, size: 1200 | 2400 = 1200) =>
	p.src ?? `/photos/${p.stem}-${size}.jpg`;
export const photoSrcset = (p: Photo) =>
	p.srcset ?? `${photoSrc(p, 1200)} 1200w, ${photoSrc(p, 2400)} 2400w`;

/**
 * The media library (/admin/media) holds these same pictures under their stem as id, imported
 * by scripts/media-import.mjs with this alt text and Jess's release. The public pages refer to
 * them as `media:<id>` in their blocks and show them from the library, static/photos only as the fallback (resolvePhoto in
 * src/lib/blocks/photos.ts); the library
 * lists this as "Used on".
 */
export const photoUsage: Record<string, readonly string[]> = {
	[photos.hero.stem]: ['Home'],
	[photos.sound.stem]: ['Home', 'The jobs', 'Try a Sunday'],
	[photos.pp.stem]: ['Home', 'The jobs'],
	[photos.stream.stem]: ['Home', 'The jobs'],
	// Retired from the site and the monthly email (Nathan, 2026-12-09); kept for older pages.
	[photos.visitor.stem]: [],
	[photos.christmasEve.stem]: ['Get involved']
};
