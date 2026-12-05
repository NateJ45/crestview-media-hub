// A brand kit file (logo, template, example picture), for signed-in people who may open the kit
// (`brand.read`). Outside /my and /wiki on purpose: the service worker saves those for offline
// use, and these files must not be kept that way. A missing or archived file answers 404.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { brandFileResponse, getBrandFile } from '#lib/server/brand.js';
import { requireCan } from '#lib/server/guards.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url, params, request }) => {
	requireCan(locals, 'brand.read', url);
	const f = await getBrandFile(env.DB, params.id);
	if (!f || f.status !== 'active') error(404, 'There is no file here.');
	const res = await brandFileResponse(env.MEDIA, f, {
		range: request.headers.get('range'),
		download: url.searchParams.has('download')
	});
	if (!res) error(404, 'There is no file here.');
	return res;
};
