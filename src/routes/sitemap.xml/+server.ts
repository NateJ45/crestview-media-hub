// The public pages, with addresses from PUBLIC_ORIGIN. Signed-in and sign-in pages are left out.
import { env } from 'cloudflare:workers';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { publicOrigin } from '#lib/server/origin.js';
import { worshipPublicOn } from '#lib/worship-public.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const PATHS = ['/', '/creative', '/learn', '/try', '/watch'];

export const GET: RequestHandler = async ({ url }) => {
	const origin = publicOrigin(env, url);
	// The worship page joins only while it is on (src/lib/worship-public.ts).
	const paths = worshipPublicOn(await getHubSettings(env.DB)) ? [...PATHS, '/worship'] : PATHS;
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...paths.map((p) => `<url><loc>${origin}${p}</loc></url>`),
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
