// A media library picture, one web size: /media/<id>/<width>.jpg (src/lib/server/media.ts).
// Anyone may load a picture that is ready for public pages (photo release on file); anything
// else only people who manage media (the library's own previews). Files never change for an
// id and width, so released ones are cached for a year.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/server/access.js';
import { getMedia, isPublicReady, mediaKey } from '#lib/server/media.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals }) => {
	const width = /^(\d{2,5})\.jpg$/.exec(params.file)?.[1];
	const m = width ? await getMedia(env.DB, params.id) : null;
	if (!m || !m.sizes.includes(Number(width))) error(404, 'Not found');
	const open = isPublicReady(m);
	if (!open && !(locals.user && can(locals.roles, 'media.upload'))) error(404, 'Not found');
	const obj = await env.MEDIA.get(mediaKey(m.id, Number(width)));
	if (!obj) error(404, 'Not found');
	return new Response(obj.body, {
		headers: {
			'content-type': obj.httpMetadata?.contentType ?? m.mime,
			'cache-control': open ? 'public, max-age=31536000, immutable' : 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
