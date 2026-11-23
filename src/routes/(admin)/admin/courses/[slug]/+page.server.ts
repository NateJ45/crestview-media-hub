// One course's editor (/admin/courses/<slug>): title, summary, job, level, lessons and quiz,
// saved as a working copy, then published. Layout guards do not cover form actions, so every
// action checks 'training.edit' again. Archive, never delete.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { COURSE_PROBLEM_WORDS, cleanCourseMeta } from '#lib/courses.js';
import { COURSE_KIND } from '#lib/server/courses.js';
import {
	DOC_PROBLEM_WORDS,
	archive,
	getBySlug,
	publish,
	saveDraft,
	unarchive
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { listPages } from '#lib/server/wiki.js';
import type { Actions, PageServerLoad } from './$types';

async function docOr404(slug: string) {
	const doc = await getBySlug(env.DB, COURSE_KIND, slug);
	if (!doc) error(404, 'There is no course at that address.');
	return doc;
}

const blank = {
	summary: '',
	job: null,
	level: 'Beginner',
	order: 0,
	lessons: [],
	quiz: { passMark: 80, questions: [] }
};

export const load: PageServerLoad = async ({ params, locals, url }) => {
	requireCan(locals, 'training.edit', url);
	const [doc, pages] = await Promise.all([docOr404(params.slug), listPages(env.DB)]);
	// A working copy that does not check out (new, or half-filled) opens with what it has.
	const m = cleanCourseMeta(doc.meta);
	const raw = (doc.meta ?? {}) as Record<string, unknown>;
	const meta = m.ok ? m.meta : { ...blank, ...raw };
	return {
		slug: doc.slug,
		doc: {
			id: doc.id,
			title: doc.title,
			status: doc.status,
			hasChanges: doc.hasChanges,
			updatedAt: doc.updatedAt,
			updatedBy: doc.updatedBy,
			publishedAt: doc.published?.at ?? null,
			publishedBy: doc.published?.by ?? null,
			archived: doc.status === 'archived'
		},
		meta,
		metaOk: m.ok,
		guides: pages.map((p) => ({ id: p.id, slug: p.slug, title: p.title }))
	};
};

export const actions: Actions = {
	save: async ({ params, locals, url, request }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const doc = await docOr404(params.slug);
		const f = await request.formData();
		let raw: unknown;
		try {
			raw = JSON.parse(String(f.get('meta') ?? '{}'));
		} catch {
			raw = null;
		}
		// The editor has no team field: a worship course keeps its team across saves.
		const prior = (doc.meta ?? {}) as Record<string, unknown>;
		if (raw && typeof raw === 'object' && prior.team === 'worship')
			(raw as Record<string, unknown>).team = 'worship';
		const meta = cleanCourseMeta(raw);
		if (!meta.ok) return fail(400, { message: COURSE_PROBLEM_WORDS[meta.problem] });
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: String(f.get('title') ?? ''),
				meta: meta.meta as unknown as Record<string, unknown>,
				expectedUpdatedAt: String(f.get('updatedAt') ?? '') || undefined
			},
			rota
		);
		if (!r.ok)
			return fail(r.problem === 'conflict' ? 409 : 400, {
				message:
					r.problem === 'conflict'
						? 'Someone else saved this course while you were editing. Reload the page to see their changes, then make yours again.'
						: DOC_PROBLEM_WORDS[r.problem]
			});
		return { ok: true, message: 'Saved. Volunteers see it once you publish.' };
	},
	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const doc = await docOr404(params.slug);
		// Only a working copy that checks out goes live.
		const meta = cleanCourseMeta(doc.meta);
		if (!meta.ok) return fail(400, { message: COURSE_PROBLEM_WORDS[meta.problem] });
		const r = await publish(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: 'Published. Volunteers see this course now.' };
	},
	archive: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const doc = await docOr404(params.slug);
		const r = await archive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: 'Archived. Volunteers no longer see it. You can bring it back.' };
	},
	unarchive: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const doc = await docOr404(params.slug);
		const r = await unarchive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: 'Brought back.' };
	}
};
