// Download from a gallery link: one picture (?pic=<media id>) or the whole gallery as a ZIP.
// Same rules as the page: 404 unless the link is valid, and only still-cleared pictures. Reads
// only: nothing is written, so these downloads are not counted.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import {
	pictureResponse,
	verifyLink,
	visiblePictures,
	zipResponse
} from '#lib/server/galleries.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ params, url }) => {
	const g = await verifyLink(env.DB, env.LINK_SECRET, params.token);
	if (!g) error(404, 'Not found');
	const pics = await visiblePictures(env.DB, g.id);
	if (!pics.length) error(404, 'Not found');
	const pic = url.searchParams.get('pic');
	if (pic) {
		const at = pics.findIndex((m) => m.id === pic);
		if (at < 0) error(404, 'Not found');
		const res = await pictureResponse(env.MEDIA, g, pics[at], at + 1);
		if (!res) error(404, 'Not found');
		return res;
	}
	return zipResponse(env.MEDIA, g, pics);
};
