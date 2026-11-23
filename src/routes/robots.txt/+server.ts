// robots.txt with the sitemap address taken from PUBLIC_ORIGIN, so it follows a change of domain.
import { env } from 'cloudflare:workers';
import { publicOrigin } from '#lib/server/origin.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = ({ url }) => {
	const origin = publicOrigin(env, url);
	const lines = [
		'User-agent: *',
		'Disallow: /my/',
		'Disallow: /admin/',
		'Disallow: /api/',
		'Disallow: /go/',
		'Disallow: /cal/',
		'Disallow: /welcome',
		'Allow: /',
		'',
		`Sitemap: ${origin}/sitemap.xml`,
		''
	];
	return new Response(lines.join('\n'), {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600'
		}
	});
};
