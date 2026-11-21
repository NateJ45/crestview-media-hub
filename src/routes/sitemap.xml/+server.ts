// The public pages, with addresses from PUBLIC_ORIGIN. Signed-in and sign-in pages are left out.
import { env } from 'cloudflare:workers';
import { publicOrigin } from '#lib/server/origin.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const PATHS = ['/', '/jobs', '/sunday', '/learn', '/get-involved', '/try', '/watch', '/team'];

export const GET: RequestHandler = ({ url }) => {
	const origin = publicOrigin(env, url);
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...PATHS.map((p) => `<url><loc>${origin}${p}</loc></url>`),
		'</urlset>',
		''
	].join('\n');
	return new Response(body, {
		headers: {
			'content-type': 'application/xml; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
