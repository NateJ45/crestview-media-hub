// The guide editor, for an existing guide (/admin/wiki/<id>) and a new one (/admin/wiki/new).
// Layout loads do not guard form actions, so each action checks the role again. 'worship.guides'
// is the way in; without the wider 'guides.edit' (the worship leader) a guide must be in the
// `worship` area ("Band and booth"), before and after the save, and can only go under a guide
// in that area. A refusal is a 403, never a quiet change of area.
// A save is a DRAFT (readers keep the live copy); `publish` replaces the live copy, asks "What did
// you change?" and writes the revision. A new guide is created as a draft, never published.
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { canEditGuideIn, guidesLimitedToWorship, WORSHIP_AREA } from '#lib/worship-access.js';
import {
	buildTree,
	createPage,
	getPageById,
	listPages,
	publishPage,
	saveDraft,
	type PageResult
} from '#lib/server/wiki.js';
import { prefillFor } from '#lib/server/chat-prefill.js';
import { flattenTree, parentChoices } from '#lib/wiki/tree-edit.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, url, locals }) => {
	requireCan(locals, 'worship.guides', url);
	const limited = guidesLimitedToWorship(locals.roles);
	const live = (await listPages(env.DB, { includeUnpublished: true })).filter((p) =>
		canEditGuideIn(locals.roles, p.area)
	);
	const rows = flattenTree(buildTree(live));
	// Every live guide, for "Link to a guide" and "Where it goes".
	const choices = parentChoices(rows).map((c) => ({
		...c,
		slug: rows.find((r) => r.page.id === c.id)!.page.slug,
		// "Link to a guide" offers published guides only.
		published: !rows.find((r) => r.page.id === c.id)!.page.neverPublished
	}));

	if (params.id === 'new') {
		const parent = url.searchParams.get('parent') ?? '';
		return {
			mode: 'new' as const,
			page: null,
			choices,
			limited,
			parentId: choices.some((c) => c.id === parent) ? parent : '',
			// A missed search can start a guide with its words as the working title.
			// A chat message's "Start a guide draft" gives its words (chat-prefill.ts) the same way.
			startTitle: ((url.searchParams.get('title') ?? '') || (await prefillFor(locals, url))).slice(
				0,
				100
			)
		};
	}
	const page = await getPageById(env.DB, params.id);
	if (!page) error(404, 'That guide is not there. It may have been removed.');
	if (!canEditGuideIn(locals.roles, page.area)) error(403, OUTSIDE);
	return {
		mode: 'edit' as const,
		page,
		choices,
		limited,
		parentId: page.parentId ?? '',
		startTitle: ''
	};
};

const text = (form: FormData, key: string) => String(form.get(key) ?? '');

const OUTSIDE = 'You can change the Band and booth guides only.';

/** The editor's fields as the server library wants them, and as the page shows them again. */
function readFields(form: FormData) {
	const symptomsText = text(form, 'symptoms');
	return {
		title: text(form, 'title'),
		summary: text(form, 'summary'),
		area: text(form, 'area'),
		jobs: form.getAll('jobs').map(String),
		symptomsText,
		symptoms: symptomsText.split(/\r?\n/),
		ask: text(form, 'ask'),
		body: text(form, 'body'),
		note: text(form, 'note').replace(/\s+/g, ' ').trim()
	};
}

function invalid(errors: Record<string, string | undefined>, values: Record<string, unknown>) {
	return fail(400, {
		message: 'A few things need fixing. They are marked below. Your text is kept.',
		errors,
		values
	});
}

/** The save and publish actions read the same fields and run the same two checks. */
async function guarded(request: Request, locals: App.Locals, url: URL, params: { id: string }) {
	const { rota } = requireCan(locals, 'worship.guides', url);
	const form = await request.formData();
	const f = readFields(form);
	const values = { ...f, jobs: f.jobs };
	// The guide as it is now, and the area it is being saved into, must both be allowed.
	const current = await getPageById(env.DB, params.id);
	if (current && !canEditGuideIn(locals.roles, current.area)) error(403, OUTSIDE);
	if (!canEditGuideIn(locals.roles, f.area)) error(403, OUTSIDE);
	const input = {
		title: f.title,
		summary: f.summary,
		area: f.area,
		jobs: f.jobs,
		symptoms: f.symptoms,
		ask: f.ask,
		body: f.body
	};
	return { rota, f, values, input, base: text(form, 'baseUpdatedAt') };
}

async function answer(
	r: PageResult,
	id: string,
	values: Record<string, unknown>,
	done: { message: string; published: boolean }
) {
	if (r.ok)
		return {
			ok: true,
			message: done.message,
			published: done.published,
			updatedAt: r.page.updatedAt,
			neverPublished: !!r.page.neverPublished
		};
	if (r.reason === 'invalid') return invalid(r.errors, values);
	if (r.reason === 'not-found')
		return fail(404, { message: 'That guide is not there any more.', values });
	const now = await getPageById(env.DB, id);
	return fail(409, {
		stale: true,
		message: `${now?.updatedBy || 'Someone'} changed this guide while you were writing. Your text is safe below. Copy what you need, then reload.`,
		values
	});
}

export const actions: Actions = {
	/** Save draft: readers keep seeing the published guide. No note asked. */
	save: async ({ request, locals, url, params }) => {
		const g = await guarded(request, locals, url, params);
		const r = await saveDraft(env.DB, params.id, g.input, g.rota, g.base);
		return answer(r, params.id, g.values, { message: 'Draft saved.', published: false });
	},

	/** Publish: the words replace the live copy; "What did you change?" is asked here. */
	publish: async ({ request, locals, url, params }) => {
		const g = await guarded(request, locals, url, params);
		if (!g.f.note) return invalid({ note: 'Say in a few words what you changed.' }, g.values);
		const r = await publishPage(env.DB, params.id, g.input, g.rota, g.base, {
			note: g.f.note.slice(0, 200)
		});
		return answer(r, params.id, g.values, { message: 'Published.', published: true });
	},

	create: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const form = await request.formData();
		const f = readFields(form);
		const values = { ...f, slug: text(form, 'slug'), parentId: text(form, 'parentId') };
		if (!canEditGuideIn(locals.roles, f.area)) error(403, OUTSIDE);
		// A worship guide goes under another worship guide or at the top, never under another team's.
		if (values.parentId && guidesLimitedToWorship(locals.roles)) {
			const parent = await getPageById(env.DB, values.parentId);
			if (!parent || parent.area !== WORSHIP_AREA) error(403, OUTSIDE);
		}
		const r = await createPage(
			env.DB,
			{
				title: f.title,
				summary: f.summary,
				area: f.area,
				jobs: f.jobs,
				symptoms: f.symptoms,
				ask: f.ask,
				body: f.body,
				slug: values.slug.trim() || undefined,
				parentId: values.parentId || null
			},
			rota,
			new Date(),
			// A new guide is a draft until its first Publish.
			{ draft: true }
		);
		if (r.ok) redirect(303, `/admin/wiki/${r.page.id}`);
		if (r.reason === 'invalid') return invalid(r.errors, values);
		return fail(400, { message: 'The guide could not be saved. Try again.', values });
	}
};
