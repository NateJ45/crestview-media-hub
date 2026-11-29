// A member's own picture (R2 `avatars/<id>/<size>`), for signed-in team members only. Anyone
// else gets the same 404 as a picture that does not exist. A new upload gets a new id, so a
// short private cache is safe; on a shared computer nothing is kept.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { PROFILE_LIMITS } from '#lib/profiles.js';
import { mediaResponse } from '#lib/server/media-serve.js';
import { avatarKey, visiblePhoto } from '#lib/server/profiles.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user || !can(locals.roles, 'team.directory')) error(404, 'Not found');
	const size = Number(params.size);
	if (size !== PROFILE_LIMITS.big && size !== PROFILE_LIMITS.small) error(404, 'Not found');
	if (!/^[0-9a-f]{32}$/.test(params.id)) error(404, 'Not found');
	const photo = await visiblePhoto(env.DB, params.id);
	if (!photo) error(404, 'Not found');
	const res = await mediaResponse(env.MEDIA, avatarKey(params.id, size), {
		range: null,
		type: photo.mime,
		cache: locals.shared ? 'private, no-store' : 'private, max-age=3600'
	});
	if (!res) error(404, 'Not found');
	return res;
};
