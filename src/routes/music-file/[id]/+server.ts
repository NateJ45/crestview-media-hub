// A chart, lyric sheet or recording, for signed-in people with a reason to open it (`mayOpenMusic`,
// docs/FEATURE-RULES.md "Music files"). Outside /my and /wiki on purpose: the service worker saves
// those for offline use. A file someone may not open and one that is not there answer alike.
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { mayOpenMusic, musicResponse } from '#lib/server/music-store.js';
import { personKey } from '#lib/server/person-key.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const GONE = 'There is no file here.';

export const GET: RequestHandler = async ({ locals, url, params, request }) => {
	if (!locals.user || !locals.role)
		redirect(303, `/sign-in?next=${encodeURIComponent(url.pathname)}`);
	const file = await mayOpenMusic(
		env.DB,
		{
			roles: locals.roles,
			person: personKey(locals),
			acting: !!locals.actor,
			email: locals.user.email,
			rota: locals.rota ?? ''
		},
		params.id
	);
	if (!file) error(404, GONE);
	const res = await musicResponse(env.MEDIA, file, {
		range: request.headers.get('range'),
		ifNoneMatch: request.headers.get('if-none-match'),
		download: url.searchParams.has('download')
	});
	if (!res) error(404, GONE);
	return res;
};
