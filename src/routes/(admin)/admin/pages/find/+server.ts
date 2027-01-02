// GET ?q= : every place on the public pages that says it, each with the address that opens its editor
// on that field (Website and words' search). Read only, for people who may edit pages: the saved
// working copy where there is one, as the editor would open it, else today's page.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { findOnPages } from '#lib/blocks/find.js';
import { validatePageMeta } from '#lib/blocks/validate.js';
import { defaultPage, isPageSlug, PAGE_INFO } from '#lib/content/pages/index.js';
import { listDocuments } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { withJobWording } from '#lib/server/job-wording.js';
import { PAGE_KIND } from '#lib/server/public-pages.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const q = (url.searchParams.get('q') ?? '').slice(0, 80);
	const saved = new Map((await listDocuments(env.DB, PAGE_KIND)).map((d) => [d.slug, d.meta]));
	const pages = await Promise.all(
		PAGE_INFO.filter((p) => isPageSlug(p.slug)).map(async ({ slug, label }) => {
			const own = saved.has(slug) ? validatePageMeta(saved.get(slug)) : null;
			return {
				slug,
				label,
				meta: await withJobWording(env.DB, own?.ok ? own.meta : defaultPage(slug))
			};
		})
	);
	return json(findOnPages(pages, q), { headers: { 'cache-control': 'no-store' } });
};
