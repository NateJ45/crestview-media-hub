// robots.txt with the sitemap address taken from PUBLIC_ORIGIN, so it follows a change of domain.
import { env } from 'cloudflare:workers';
import { publicOrigin } from '#lib/server/origin.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const PREVIEW_BOTS = [
	'Twitterbot',
	'facebookexternalhit',
	'LinkedInBot',
	'Slackbot',
	'Discordbot',
	'WhatsApp',
	'TelegramBot'
];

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
		// Link previews (DESIGN.md "Share cards"): these fetch only a link someone pasted, never
		// crawl. A team or coordinator link lands them on /sign-in, whose share card names the
		// place and nothing in it. One-tap and calendar links stay closed to them too.
		...PREVIEW_BOTS.map((bot) => `User-agent: ${bot}`),
		'Disallow: /api/',
		'Disallow: /go/',
		'Disallow: /cal/',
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
