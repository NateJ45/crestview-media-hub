// The announcement loop player (docs/REFERENCE.md "Sunday prep"): a full-screen, no-chrome page the booth opens
// on the projector machine. Signed in ('loop.view'); it reads only, never writes. It shows the
// slides live today, in order, and asks again every few minutes so an ended slide drops off.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { getMediaMany, isVideo, mediaUrl, videoUrl } from '#lib/server/media.js';
import { loopFor } from '#lib/server/prep.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
	requireCan(locals, 'loop.view', url);
	setHeaders({ 'cache-control': 'private, no-store' });
	const slides = await loopFor(env.DB, todayIso());
	const media = await getMediaMany(
		env.DB,
		slides.map((s) => s.media)
	);
	return {
		slides: slides.flatMap((s) => {
			const m = media.get(s.media);
			if (!m) return [];
			const video = isVideo(m);
			return [
				{
					id: s.id,
					title: s.title,
					video,
					src: video ? videoUrl(m.id) : mediaUrl(m.id, m.sizes[m.sizes.length - 1] ?? 0),
					alt: m.alt,
					seconds: s.seconds
				}
			];
		})
	};
};
