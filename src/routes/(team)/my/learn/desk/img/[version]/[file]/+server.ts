// One picture of the sound desk trainer's render set, from R2 `MEDIA` (desk/<version>/<view>.webp).
// Team only, like the page (practice.play). A version's files never change, so they cache for a
// year in the reader's own browser; a new render set is a new version and a new address.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { deskImageKey } from '#lib/server/desk-set.js';
import { mediaResponse } from '#lib/server/media-serve.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	requireCan(locals, 'practice.play', url);
	const key = deskImageKey(params.version, params.file);
	if (!key || !env.MEDIA) error(404, 'Not found');
	const res = await mediaResponse(env.MEDIA, key, {
		range: null,
		type: 'image/webp',
		cache: 'private, max-age=31536000, immutable'
	});
	if (!res) error(404, 'Not found');
	return res;
};
