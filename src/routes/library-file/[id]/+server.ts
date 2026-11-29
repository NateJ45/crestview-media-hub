// A library document's file, for signed-in people who may see that document. Outside /my and
// /wiki on purpose: the service worker saves those for offline use, and these files must not
// be kept that way. A document someone may not see and one that is not there answer alike.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { getLibraryItem, seesPrivate } from '#lib/server/library.js';
import { libraryFileResponse } from '#lib/server/library-files.js';
import type { RequestHandler } from './$types';

export const prerender = false;

const GONE = 'There is no file here.';

export const GET: RequestHandler = async ({ locals, url, params, request }) => {
	requireCan(locals, 'library.read', url);
	const item = await getLibraryItem(env.DB, params.id, { priv: seesPrivate(locals.roles) });
	if (!item?.file) error(404, GONE);
	const res = await libraryFileResponse(env.MEDIA, item.file, {
		range: request.headers.get('range'),
		download: url.searchParams.has('download')
	});
	if (!res) error(404, GONE);
	return res;
};
