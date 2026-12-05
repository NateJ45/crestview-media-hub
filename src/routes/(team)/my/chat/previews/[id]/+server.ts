// A link preview's picture (build A2, docs/REFERENCE.md "Team chat" "Link previews"): the hub's own copy
// of a page's picture, fetched once when a message was sent, so the CSP `img-src` never grows. For
// anyone who may read chat; never public. A plain 404 for anything else.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { previewThumb, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, params, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const f = await previewThumb(env.DB, env.MEDIA, viewerOf(locals), params.id);
	if (!f) error(404, 'Not found');
	return new Response(f.body, {
		headers: {
			'content-type': f.mime,
			'cache-control': 'private, max-age=86400',
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox"
		}
	});
};
