// One document. A document someone may not see and one that is not there are the same 404.
// Linked documents (what replaces this one, what it replaces) are only the ones this person
// may see.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listGear } from '#lib/server/gear.js';
import { getLibraryItem, listLibrary, seesPrivate } from '#lib/server/library.js';
import { listPages } from '#lib/server/wiki.js';
import { flagOutOfDate, hasOpenFlag, lastChecked } from '#lib/server/library-flags.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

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
	const [checkedAt, flagged] = await Promise.all([
		lastChecked(env.DB, doc.id),
		hasOpenFlag(env.DB, doc.id, personKey(locals))
	]);
	return {
		doc,
		// "Checked": the later of its last edit and the day a coordinator last answered a flag.
		checkedAt: [doc.updatedAt, checkedAt ?? ''].sort().at(-1) ?? '',
		flagged,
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

export const actions: Actions = {
	// "Flag as out of date": D1 only, nobody is emailed. Re-check the role and that this person
	// may see the document at all (layout loads do not guard form actions).
	flag: async ({ request, locals, url, params }) => {
		requireCan(locals, 'library.read', url);
		const doc = await getLibraryItem(env.DB, params.id, { priv: seesPrivate(locals.roles) });
		if (!doc) return fail(404, { message: 'That document is not in the library any more.' });
		const note = String((await request.formData()).get('note') ?? '');
		const r = await flagOutOfDate(env.DB, doc.id, personKey(locals), note);
		return r.ok ? { message: r.message } : fail(400, { message: r.message });
	}
};
