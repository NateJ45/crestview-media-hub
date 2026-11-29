// One document. A document someone may not see and one that is not there are the same 404.
// Linked documents (what replaces this one, what it replaces) are only the ones this person
// may see.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listGear } from '#lib/server/gear.js';
import { getLibraryItem, listLibrary, seesPrivate } from '#lib/server/library.js';
import { listPages } from '#lib/server/wiki.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'library.read', url);
	const priv = seesPrivate(locals.roles);
	const doc = await getLibraryItem(env.DB, params.id, { priv });
	if (!doc) error(404, 'That document is not in the library any more.');
	const [all, gear, pages] = await Promise.all([
		listLibrary(env.DB, { priv }),
		listGear(env.DB),
		listPages(env.DB)
	]);
	const titles = new Map(pages.map((p) => [p.slug, p.title]));
	const byId = new Map(all.map((d) => [d.id, d]));
	const next = doc.supersededBy ? byId.get(doc.supersededBy) : undefined;
	const wanted = Number(url.searchParams.get('page'));
	return {
		doc,
		canManage: priv,
		page: Number.isInteger(wanted) && wanted > 0 && wanted <= 999 ? wanted : null,
		replacedBy: next ? { id: next.id, title: next.title } : null,
		replaces: all
			.filter((d) => d.supersededBy === doc.id)
			.map((d) => ({ id: d.id, title: d.title })),
		gear: gear.filter((g) => doc.gear.includes(g.id)).map((g) => ({ id: g.id, name: g.name })),
		guides: doc.guides.flatMap((slug) => {
			const title = titles.get(slug);
			return title ? [{ slug, title }] : [];
		})
	};
};
