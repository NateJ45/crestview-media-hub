// One course's editor (/admin/courses/<slug>): title, summary, job, level, lessons and quiz,
// saved as a working copy, then published. Layout guards do not cover form actions, so every
// action checks 'training.edit' again. Archive, never delete. `writeLesson` starts a lesson's own
// page and opens it; publishing takes new lessons' pages with it (#lib/server/course-editing.ts).
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { withFrom } from '#lib/back-link.js';
import { can } from '#lib/capabilities.js';
import { COURSE_PROBLEM_WORDS, cleanCourseMeta } from '#lib/courses.js';
import { courseNeeds, pageOf } from '#lib/course-lessons.js';
import {
	COURSE_CONFLICT,
	lessonGuides,
	lessonsToPublish,
	publishLessons,
	startLesson
} from '#lib/server/course-editing.js';
import { COURSE_KIND } from '#lib/server/courses.js';
import {
	DOC_PROBLEM_WORDS,
	archive,
	getBySlug,
	publish,
	saveDraft,
	unarchive,
	type Doc
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { canEditGuideIn } from '#lib/worship-access.js';
import type { Actions, PageServerLoad } from './$types';

async function docOr404(slug: string) {
	const doc = await getBySlug(env.DB, COURSE_KIND, slug);
	if (!doc) error(404, 'There is no course at that address.');
	return doc;
}

/** The course as the editor sent it. It has no team field: a worship course keeps its team. */
function metaFrom(f: FormData, doc: Doc): unknown {
	let raw: unknown;
	try {
		raw = JSON.parse(String(f.get('meta') ?? '{}'));
	} catch {
		return null;
	}
	if (raw && typeof raw === 'object' && doc.meta?.team === 'worship')
		(raw as Record<string, unknown>).team = 'worship';
	return raw;
}

const blank = {
	summary: '',
	job: null,
	level: 'Beginner',
	order: 0,
	lessons: [],
	quiz: { passMark: 85, questions: [] }
};

export const load: PageServerLoad = async ({ params, locals, url }) => {
	requireCan(locals, 'training.edit', url);
	const [doc, pages] = await Promise.all([docOr404(params.slug), lessonGuides(env.DB)]);
	// A working copy that does not check out (new, or half-filled) opens with what it has.
	const m = cleanCourseMeta(doc.meta);
	const raw = (doc.meta ?? {}) as Record<string, unknown>;
	const meta = m.ok ? m.meta : { ...blank, ...raw };
	// Any published guide can be a lesson; a page nobody has published yet shows only where it
	// already is one.
	const mine = new Set(
		(Array.isArray(meta.lessons) ? meta.lessons : []).map((l) => pageOf(pages, doc.slug, l)?.id)
	);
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
		/** What the saved course still needs before it can go live, in words; '' when nothing. */
		needs: m.ok ? courseNeeds(m.meta, doc.status === 'published') : COURSE_PROBLEM_WORDS[m.problem],
		guides: pages.filter((g) => g.stand === 'live' || g.stand === 'changes' || mine.has(g.id)),
		/** May they write a lesson's words (a guide in the course area)? */
		mayWrite: canEditGuideIn(locals.roles, 'course')
	};
};

export const actions: Actions = {
	save: async ({ params, locals, url, request }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const doc = await docOr404(params.slug);
		const f = await request.formData();
		const meta = cleanCourseMeta(metaFrom(f, doc));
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
				message: r.problem === 'conflict' ? COURSE_CONFLICT : DOC_PROBLEM_WORDS[r.problem]
			});
		return { ok: true, message: 'Saved. Volunteers see it once you publish.' };
	},
	writeLesson: async ({ params, locals, url, request }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		// A lesson's words are a guide: starting one asks for that right as well.
		if (!canEditGuideIn(locals.roles, 'course'))
			error(403, 'Only people who look after the guides can write a lesson.');
		const doc = await docOr404(params.slug);
		const f = await request.formData();
		const r = await startLesson(
			env.DB,
			doc,
			{
				title: String(f.get('title') ?? ''),
				meta: metaFrom(f, doc),
				expectedUpdatedAt: String(f.get('updatedAt') ?? ''),
				lesson: String(f.get('lesson') ?? '')
			},
			rota
		);
		if (!r.ok) return fail(r.status, { lessonProblem: r.message });
		redirect(303, withFrom(`/admin/wiki/${r.page}`, `/admin/courses/${doc.slug}`));
	},
	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const doc = await docOr404(params.slug);
		// Only a working copy that checks out goes live.
		const meta = cleanCourseMeta(doc.meta);
		if (!meta.ok) return fail(400, { message: COURSE_PROBLEM_WORDS[meta.problem] });
		const needs = courseNeeds(meta.meta, doc.status === 'published');
		if (needs) return fail(400, { message: `Saved, but not published. ${needs}` });
		// Every lesson needs a page a volunteer can open. New ones go out with the course.
		const out = await lessonsToPublish(env.DB, doc.slug, meta.meta.lessons);
		if (!out.ok) return fail(400, { message: out.message });
		const fresh = out.drafts.length;
		if (fresh) {
			if (!can(locals.roles, 'guides.publish'))
				return fail(403, {
					message:
						'This course has a new lesson, and only people who look after the guides can publish that.'
				});
			const why = await publishLessons(env.DB, out.drafts, doc.title, rota);
			if (why) return fail(409, { message: why });
		}
		const r = await publish(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			ok: true,
			message: `Published${fresh ? `, with ${fresh === 1 ? 'the new lesson' : `${fresh} new lessons`}` : ''}. Volunteers see this course now.`
		};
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
