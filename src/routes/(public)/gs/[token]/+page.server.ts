// A gallery link for someone outside the hub (src/lib/server/galleries.ts "links"): no sign-in,
// view and download only. 404 for anything but a valid, unexpired, unrevoked link on an active
// gallery, and while LINK_SECRET is unset. Nothing is written for any caller (so downloads
// through a link are not counted). Pictures are read live and only while cleared for use.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { toPic, verifyLink, visiblePictures } from '#lib/server/galleries.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, setHeaders }) => {
	const g = await verifyLink(env.DB, env.LINK_SECRET, params.token);
	if (!g) error(404, 'Not found');
	setHeaders({
		'cache-control': 'private, no-store',
		'referrer-policy': 'no-referrer',
		'x-robots-tag': 'noindex, nofollow'
	});
	const pics = (await visiblePictures(env.DB, g.id)).map(toPic);
	return { title: g.title, note: g.note, pics, token: params.token };
};
