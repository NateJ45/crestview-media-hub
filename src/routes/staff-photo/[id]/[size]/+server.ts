// A church staff member's photo (R2 `staff/<id>/<size>`), for signed-in team members only.
// Anyone else, an unknown id, and an id the PUBLISHED staff list does not use all get the same
// 404. A new upload gets a new id, so a short private cache is safe; on a shared computer
// nothing is kept.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { PROFILE_LIMITS } from '#lib/profiles.js';
import { mediaResponse } from '#lib/server/media-serve.js';
import { isPublishedStaffPhoto, staffPhotoKey } from '#lib/server/church-staff.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ params, locals }) => {
	if (!locals.user || !can(locals.roles, 'team.directory')) error(404, 'Not found');
	const size = Number(params.size);
	if (size !== PROFILE_LIMITS.big && size !== PROFILE_LIMITS.small) error(404, 'Not found');
	if (!(await isPublishedStaffPhoto(env.DB, params.id))) error(404, 'Not found');
	const res = await mediaResponse(env.MEDIA, staffPhotoKey(params.id, size), {
		range: null,
		type: 'image/webp',
		cache: locals.shared ? 'private, no-store' : 'private, max-age=3600'
	});
	if (!res) error(404, 'Not found');
	return res;
};
