// The media library: every picture and video, searchable, with where it is used and whether a
// photo release is on file. Editors, coordinators and admins (media.upload).
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import {
	isPublicReady,
	isVideo,
	listMedia,
	mediaImage,
	mediaUsage,
	videoPoster,
	videoUrl,
	type Media,
	type MediaFilter
} from '#lib/server/media.js';
import { photoUsage } from '#lib/content/photos.js';
import type { PageServerLoad } from './$types';

const FILTERS: MediaFilter[] = ['all', 'ready', 'needs-release', 'needs-details', 'archived'];

/** The tile picture: a picture's own web size, or a video's poster (empty when it has none). */
async function tileOf(m: Media) {
	if (!isVideo(m)) return { image: mediaImage(m), video: undefined };
	const poster = await videoPoster(env.DB, m);
	return {
		image: {
			src: poster?.src ?? '',
			srcset: '',
			alt: m.alt,
			width: m.width,
			height: m.height,
			objectPosition: `${Math.round(m.focalX * 100)}% ${Math.round(m.focalY * 100)}%`
		},
		video: { src: videoUrl(m.id), poster: poster?.src ?? null }
	};
}

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'media.upload', url);
	const q = (url.searchParams.get('q') ?? '').slice(0, 80);
	const f = url.searchParams.get('show') as MediaFilter;
	const filter = FILTERS.includes(f) ? f : 'all';
	const [items, usage, pictures] = await Promise.all([
		listMedia(env.DB, { q, filter }),
		mediaUsage(env.DB, photoUsage),
		listMedia(env.DB, { kind: 'image' })
	]);
	return {
		q,
		filter,
		// Pictures a new video may use as its poster.
		posterChoices: pictures.map((m) => ({ id: m.id, alt: m.alt, src: mediaImage(m).src })),
		items: await Promise.all(
			items.map(async (m) => ({
				id: m.id,
				kind: m.kind,
				duration: m.duration,
				...(await tileOf(m)),
				caption: m.caption,
				ready: isPublicReady(m),
				// No description yet (a bulk upload): the chip says "Needs details".
				noAlt: !m.alt.trim(),
				// Released, but waiting on a coordinator (never says for whom).
				held: m.held && m.releaseOnFile,
				archived: m.status === 'archived',
				releaseBy: m.releaseBy,
				usedOn: usage[m.id] ?? [],
				updatedAt: m.updatedAt,
				updatedBy: m.updatedBy
			}))
		)
	};
};
