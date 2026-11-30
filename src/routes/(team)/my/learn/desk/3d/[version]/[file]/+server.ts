// The sound desk trainer's 3D model and its sidecar, from R2 `MEDIA`
// (desk/<version>/3d/model.glb.gz and model.json). Team only, the same guard as the page and its
// pictures (practice.play). A version's files never change, so they cache for a year in the
// reader's own browser; a new model is a new version and a new address. The model stays
// gzipped all the way: the browser unpacks it (DecompressionStream) before three.js reads it.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { desk3dFileKey } from '#lib/desk3d.js';
import { DESK3D_TYPES } from '#lib/server/desk3d.js';
import { mediaResponse } from '#lib/server/media-serve.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	requireCan(locals, 'practice.play', url);
	const key = desk3dFileKey(params.version, params.file);
	if (!key || !env.MEDIA) error(404, 'Not found');
	const res = await mediaResponse(env.MEDIA, key, {
		range: null,
		type: DESK3D_TYPES[params.file as keyof typeof DESK3D_TYPES],
		cache: 'private, max-age=31536000, immutable'
	});
	if (!res) error(404, 'Not found');
	return res;
};
