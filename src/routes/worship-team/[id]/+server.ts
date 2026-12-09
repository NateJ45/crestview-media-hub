// One worship document file: /worship-team/<id>, for the team and church staff (worship.read).
// PDFs open in the browser; Word files download with their own name (?download forces it).
// Archived ones only for coordinators (worship.manage), so the admin page can still open them.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { extOf, getWorshipDoc, worshipKey } from '#lib/server/worship-docs.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, locals, url }) => {
	requireCan(locals, 'worship.read', url);
	const doc = await getWorshipDoc(env.DB, params.id);
	if (!doc) error(404, 'Not found');
	if (doc.status !== 'active' && !can(locals.roles, 'worship.manage')) error(404, 'Not found');
	const obj = await env.MEDIA.get(worshipKey(doc.id));
	if (!obj) error(404, 'Not found');
	const inline = extOf(doc.fileName) === 'pdf' && !url.searchParams.has('download');
	const ascii = doc.fileName.replace(/[^\x20-\x7e]/g, '_');
	return new Response(obj.body, {
		headers: {
			'content-type': doc.mime,
			'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
			'cache-control': 'private, no-store',
			'x-content-type-options': 'nosniff'
		}
	});
};
