// A media library file (src/lib/server/media.ts): a picture's web size /media/<id>/<width>.jpg
// or small WebP copy /media/<id>/<width>.webp,
// a video /media/<id>/video.mp4, or the poster stored with a video /media/<id>/poster.jpg and its
// small WebP copies /media/<id>/<width>.webp (2026-12-11).
// Anyone may load one that is ready for public pages (release on file); anything else only
// people who manage media (the library's own previews). Released ones are cached for a day and
// then checked again with their ETag (304 when unchanged), so a picture held back or withdrawn
// stops showing within a day. Videos answer Range requests (206, which iOS
// Safari needs before it will play) through mediaResponse.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import {
	getMedia,
	isPublicReady,
	isVideo,
	mediaKey,
	OWN_POSTER,
	posterKey,
	smallKey,
	videoKey
} from '#lib/server/media.js';
import { isGearPhoto } from '#lib/server/gear.js';
import { isPrepMedia } from '#lib/server/prep.js';
import { isNewsCover } from '#lib/server/news-cover.js';
import { readerFor } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { isReviewVideo } from '#lib/server/video-review.js';
import { mediaResponse, PUBLIC_MEDIA_CACHE } from '#lib/server/media-serve.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals, request }) => {
	const m = await getMedia(env.DB, params.id);
	if (!m) error(404, 'Not found');
	let key: string | null = null;
	let type = m.mime as string;
	// A small copy is the same picture (a video's: of its own poster), so the same rules below
	// decide who may load it.
	const small = /^(\d{2,5})\.webp$/.exec(params.file)?.[1];
	if (small && m.small.includes(Number(small))) {
		key = smallKey(m.id, Number(small));
		type = 'image/webp';
	} else if (isVideo(m)) {
		if (params.file === 'video.mp4') key = videoKey(m.id);
		else if (params.file === 'poster.jpg' && m.poster === OWN_POSTER) {
			key = posterKey(m.id);
			type = 'image/jpeg';
		}
	} else {
		const width = /^(\d{2,5})\.jpg$/.exec(params.file)?.[1];
		if (width && m.sizes.includes(Number(width))) key = mediaKey(m.id, Number(width));
	}
	if (!key) error(404, 'Not found');
	const open = isPublicReady(m);
	// A gear item's photo needs no release (signed-in only, equipment never people): gear readers
	// may see it, nobody else (docs/BOOTH-MAP-PLAN.md).
	const mayManage = !!locals.user && can(locals.roles, 'media.upload');
	const mayGear =
		!open && !mayManage && !!locals.user && can(locals.roles, 'gear.read') && !isVideo(m)
			? await isGearPhoto(env.DB, m.id)
			: false;
	// Series art and loop slides were checked when a leader put them there (no release, but a
	// leader ticked "nobody is in it"; never held). Signed-in team only (docs/REFERENCE.md "Sunday prep").
	const mayPrep =
		!open &&
		!mayManage &&
		!mayGear &&
		!!locals.user &&
		(can(locals.roles, 'prep.read') || can(locals.roles, 'loop.view')) &&
		(await isPrepMedia(env.DB, m.id));
	// A Team news cover was checked when saved and is checked again here: signed-in readers of
	// that live post only (docs/REFERENCE.md "Team news and email words"), never public.
	const mayNews =
		!open &&
		!mayManage &&
		!mayGear &&
		!mayPrep &&
		!!locals.user &&
		(can(locals.roles, 'team.enter') || can(locals.roles, 'worship.enter')) &&
		!isVideo(m)
			? await isNewsCover(env.DB, m.id, () =>
					readerFor(env.DB, locals.rota, locals.roles, todayIso())
				)
			: false;
	// A video under review needs no release either: signed-in review people only (docs/REFERENCE.md "Video
	// review"). It never reaches a public page, because public pages need isPublicReady.
	const mayReview =
		!open &&
		!mayManage &&
		!mayGear &&
		!mayPrep &&
		!mayNews &&
		!!locals.user &&
		can(locals.roles, 'reviews.read') &&
		isVideo(m)
			? await isReviewVideo(env.DB, m.id)
			: false;
	if (!open && !mayManage && !mayGear && !mayPrep && !mayNews && !mayReview)
		error(404, 'Not found');
	const res = await mediaResponse(env.MEDIA, key, {
		range: isVideo(m) && params.file === 'video.mp4' ? request.headers.get('range') : null,
		type,
		cache: open ? PUBLIC_MEDIA_CACHE : 'private, no-store',
		ifNoneMatch: open ? request.headers.get('if-none-match') : null
	});
	if (!res) error(404, 'Not found');
	return res;
};
