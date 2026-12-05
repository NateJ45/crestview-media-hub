// One gallery: a grid with a lightbox, Download one and Download all. 404 for a gallery the
// person may not see (mayViewGallery) and for one that is not there, alike. Pictures are read
// live and only while ready (the under-18 hold included). Leaders get an Edit link and the
// download count (a number, never who).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { mayViewGallery } from '#lib/galleries.js';
import { getGallery, toPic, visiblePictures } from '#lib/server/galleries.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'galleries.read', url);
	const g = await getGallery(env.DB, params.id);
	if (!g || !mayViewGallery(locals.roles, g)) error(404, 'There is no gallery here.');
	const pics = (await visiblePictures(env.DB, g.id)).map(toPic);
	const mayManage = can(locals.roles, 'galleries.manage');
	return {
		gallery: { id: g.id, title: g.title, note: g.note, archived: g.status === 'archived' },
		pics,
		mayManage,
		downloads: mayManage ? g.downloads : null
	};
};
