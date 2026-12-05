// Download one picture (?pic=<media id>) or the whole gallery as a ZIP, for someone who may see
// the gallery. Same rules as the page: 404 for what a person may not see, only still-ready
// pictures, location already stripped when they were stored. A download is COUNTED (a number on
// the gallery, never who). The ZIP is streamed one picture at a time.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { mayViewGallery } from '#lib/galleries.js';
import {
	countDownload,
	getGallery,
	pictureResponse,
	visiblePictures,
	zipResponse
} from '#lib/server/galleries.js';
import { requireCan } from '#lib/server/guards.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url, params }) => {
	requireCan(locals, 'galleries.read', url);
	const g = await getGallery(env.DB, params.id);
	if (!g || !mayViewGallery(locals.roles, g)) error(404, 'There is no gallery here.');
	const pics = await visiblePictures(env.DB, g.id);
	if (!pics.length) error(404, 'There is nothing to download.');
	const pic = url.searchParams.get('pic');
	await countDownload(env.DB, g.id);
	if (pic) {
		const at = pics.findIndex((m) => m.id === pic);
		if (at < 0) error(404, 'There is no picture here.');
		const res = await pictureResponse(env.MEDIA, g, pics[at], at + 1);
		if (!res) error(404, 'There is no picture here.');
		return res;
	}
	return zipResponse(env.MEDIA, g, pics);
};
