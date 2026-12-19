// One help card's editor (panic.edit); the slug "new" starts an empty one. Saving puts the
// card live in one step, keeping every earlier version in document_revisions.
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import type { GearJob } from '#lib/gear.js';
import type { PanicContent } from '#lib/panic.js';
import { requireCan } from '#lib/server/guards.js';
import { listGear } from '#lib/server/gear.js';
import { getPanicRecord, savePanicCard } from '#lib/server/panic-cards.js';
import { listPages } from '#lib/server/wiki.js';
import { listLibrary } from '#lib/server/library.js';
import type { Actions, PageServerLoad } from './$types';

const EMPTY: PanicContent = { title: '', job: '', tries: [], grab: '', gear: [], fallback: '' };

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'panic.edit', url);
	const isNew = params.slug === 'new';
	const record = isNew ? null : await getPanicRecord(env.DB, params.slug);
	if (!isNew && !record) error(404, 'That card is not there.');
	if (record?.archived) redirect(303, '/my/help?view=manage');
	const [pages, gear, library] = await Promise.all([
		listPages(env.DB),
		listGear(env.DB),
		// Operators see the card, so only documents the whole team may open can be linked.
		listLibrary(env.DB, { priv: false })
	]);
	return {
		slug: params.slug,
		card: record ?? EMPTY,
		draft: record?.draft ?? false,
		expected: record?.updatedAt ?? '',
		saved: url.searchParams.get('saved') === '1',
		gear,
		documents: library.map((d) => ({ id: d.id, title: d.title, old: d.status !== 'current' })),
		guides: pages
			.map((p) => ({ slug: p.slug, title: p.title }))
			.sort((a, b) => a.title.localeCompare(b.title))
	};
};

export const actions: Actions = {
	save: async ({ request, locals, url, params }) => {
		const { rota } = requireCan(locals, 'panic.edit', url);
		const f = await request.formData();
		const field = (k: string) => String(f.get(k) ?? '');
		const guides = f.getAll('guide').map(String);
		const content: PanicContent = {
			title: field('title'),
			job: field('job') as GearJob | '',
			tries: f.getAll('step').map((s, i) => ({ text: String(s), guide: guides[i] ?? '' })),
			grab: field('grab'),
			gear: f.getAll('gear').map(String),
			fallback: field('fallback'),
			docs: f.getAll('docs').map(String)
		};
		const r = await savePanicCard(
			env.DB,
			rota,
			params.slug === 'new' ? null : params.slug,
			content,
			field('expected')
		);
		if (r.ok) redirect(303, `/admin/panic/${r.slug}?saved=1`);
		if ('problems' in r)
			return fail(400, { problems: r.problems, message: 'Not saved yet. Check the marked boxes.' });
		return fail(409, { message: r.message });
	}
};
