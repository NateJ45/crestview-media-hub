// Courses: every course with its state, "New course" (title and address), and the archived
// ones apart with "Bring back". Layout guards do not cover form actions, so each action
// checks 'training.edit' again. Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { cleanCourseMeta, uncheckedQuestions } from '#lib/courses.js';
import { COURSE_KIND, courseDocs, reviewMeta } from '#lib/server/courses.js';
import {
	DOC_PROBLEM_WORDS,
	createDocument,
	getBySlug,
	isSlug,
	unarchive
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'training.edit', url);
	const docs = await courseDocs(env.DB, true);
	const items = docs.map((d) => {
		const m = cleanCourseMeta(d.meta);
		const rm = reviewMeta(d);
		return {
			slug: d.slug,
			title: d.title,
			state:
				d.status === 'archived'
					? ('archived' as const)
					: d.status === 'draft'
						? ('draft' as const)
						: d.hasChanges
							? ('changes' as const)
							: ('live' as const),
			lessons: m.ok ? m.meta.lessons.length : 0,
			questions: m.ok ? m.meta.quiz.questions.length : 0,
			/** Questions (exam and lesson checks) no person has checked yet. */
			waiting: rm ? uncheckedQuestions(rm).length : 0,
			editedBy: d.updatedBy,
			editedAt: d.updatedAt
		};
	});
	// Questions no person has checked yet, across the live courses (archived ones skipped).
	const waiting = docs
		.filter((d) => d.status !== 'archived')
		.reduce((n, d) => {
			const meta = reviewMeta(d);
			return n + (meta ? uncheckedQuestions(meta).length : 0);
		}, 0);
	return {
		waiting,
		items: items.filter((i) => i.state !== 'archived'),
		archived: items.filter((i) => i.state === 'archived')
	};
};

const slugFrom = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/g, '');

export const actions: Actions = {
	start: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const f = await request.formData();
		const title = String(f.get('title') ?? '')
			.replace(/\s+/g, ' ')
			.trim();
		const slug = String(f.get('slug') ?? '').trim() || slugFrom(title);
		const values = { title, slug };
		if (!title) return fail(400, { message: 'Give the course a short title first.', ...values });
		if (title.length > 120)
			return fail(400, { message: 'Keep the title under 120 letters.', ...values });
		if (slug.includes('/') || !isSlug(slug))
			return fail(400, {
				message: 'The address can use small letters, numbers and dashes only.',
				...values
			});
		if (await getBySlug(env.DB, COURSE_KIND, slug))
			return fail(400, { message: 'A course already has that address.', ...values });
		const r = await createDocument(
			env.DB,
			{
				kind: COURSE_KIND,
				slug,
				title,
				meta: {
					summary: '',
					job: null,
					level: 'Beginner',
					order: 0,
					lessons: [],
					quiz: { passMark: 85, questions: [] }
				}
			},
			rota
		);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], ...values });
		redirect(303, `/admin/courses/${r.doc.slug}`);
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const slug = String((await request.formData()).get('slug') ?? '');
		const doc = await getBySlug(env.DB, COURSE_KIND, slug);
		if (!doc) return fail(404, { message: 'There is no course at that address.' });
		const r = await unarchive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: `Brought back: ${doc.title}.` };
	}
};
