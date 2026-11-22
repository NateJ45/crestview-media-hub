// The page editor's preview (/preview/home): the saved working copy of a public page drawn
// inside the public layout exactly as visitors would see it, with a slim "Preview, not live"
// bar. Only for people who may edit pages (pages.edit); never cached, never indexed, and
// it writes nothing. The editor shows it in an iframe after "Save and preview".
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { isPageSlug, PAGE_INFO } from '#lib/content/pages/index.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { loadWorkingPage } from '#lib/server/public-pages.js';
import { loadOpenRoles } from '#lib/server/public-sunday.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ params, locals, url, setHeaders }) => {
	requireCan(locals, 'pages.edit', url);
	if (!isPageSlug(params.slug)) error(404, 'There is no public page with that name.');
	setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	const slug = params.slug;
	const [page, roles] = await Promise.all([
		loadWorkingPage(env.DB, slug),
		slug === 'home' ? loadOpenRoles(env.DB, todayIso()) : Promise.resolve([])
	]);
	return { ...page, slug, info: PAGE_INFO.find((p) => p.slug === slug)!, roles };
};
