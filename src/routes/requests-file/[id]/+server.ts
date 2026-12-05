// A media request's picture, for the person who sent the request and for leaders who run the
// board (`requests.manage`). Outside /my and /admin on purpose: the service worker saves those
// for offline use, and these must not be kept that way. Anyone else, and a picture that is not
// there, get the same answer.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { requestFile } from '#lib/server/media-requests.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url, params }) => {
	requireCan(locals, 'requests.send', url);
	const got = await requestFile(env.DB, env.MEDIA, params.id);
	const mine = got && got.requesterKey === personKey(locals);
	if (!got || !(mine || can(locals.roles, 'requests.manage')))
		error(404, 'There is no picture here.');
	return new Response(got.body, {
		headers: {
			'content-type': got.file.mime,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
