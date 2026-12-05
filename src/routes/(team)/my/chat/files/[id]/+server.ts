// One team emoji or shelf GIF (docs/REFERENCE.md "Team chat"). Signed-in people chat is open to only: never
// public, never cached by a shared cache. A plain 404 for anything else.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { chatFile, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, params }) => {
	if (!locals.role) error(404, 'Not found');
	const f = await chatFile(env.DB, env.MEDIA, viewerOf(locals), params.id);
	if (!f) error(404, 'Not found');
	return new Response(f.body, {
		headers: {
			'content-type': f.mime,
			'cache-control': 'private, max-age=86400',
			'x-content-type-options': 'nosniff'
		}
	});
};
