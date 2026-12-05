// One chat picture (team chat step 5, docs/REFERENCE.md "Team chat"). Signed-in people who may open the
// picture's room RIGHT NOW (`accessForRoom`, inside `chatPicture`); a taken-down or hidden
// message's picture for leaders only. Never public, never cached by a shared cache, never in the
// media library unless a leader moved it there. Every refusal is the same plain 404.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { chatPicture, viewerOf } from '#lib/server/chat.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, params, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const f = await chatPicture(env.DB, env.MEDIA, viewerOf(locals), params.id);
	if (!f) error(404, 'Not found');
	return new Response(f.body, {
		headers: {
			'content-type': f.mime,
			// Private and short: a hidden message's picture should leave a phone's cache soon.
			'cache-control': 'private, max-age=600',
			'x-content-type-options': 'nosniff',
			'content-security-policy': "default-src 'none'; sandbox"
		}
	});
};
