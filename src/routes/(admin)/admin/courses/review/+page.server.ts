// Questions to check (/admin/courses/review): the course questions no person has checked yet,
// with their right answers laid out, and a button to mark each one (or a whole course) checked.
// Coordinators and editors see every course; a worship leader sees only worship-team courses.
// Layout guards do not cover form actions, so the action checks 'courses.review' and the
// course again. A tick is a saved change with history (tickChecked); nothing is deleted.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { allQuestions, type CourseMeta, type QuizQuestion } from '#lib/courses.js';
import {
	courseDoc,
	courseDocs,
	courseVisibleTo,
	reviewMeta,
	tickChecked
} from '#lib/server/courses.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

/** Who may review this course: training editors any, worship leaders worship-team ones only. */
function mayReview(roles: App.Locals['roles'], meta: CourseMeta): boolean {
	return (
		can(roles, 'training.edit') || (courseVisibleTo(roles, { meta }) && meta.team === 'worship')
	);
}

const answerLines = (q: QuizQuestion) =>
	q.choices.map((text, i) => ({
		text,
		right:
			q.type === 'order'
				? true
				: q.type === 'many'
					? Array.isArray(q.answer) && q.answer.includes(i)
					: q.answer === i
	}));

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'courses.review', url);
	const docs = await courseDocs(env.DB);
	const courses = [];
	for (const d of docs) {
		const meta = reviewMeta(d);
		if (!meta || !mayReview(locals.roles, meta)) continue;
		const lessonNo = new Map(meta.lessons.map((l, i) => [l.id, i + 1]));
		const groups = new Map<
			string,
			{
				where: string;
				label: string;
				questions: {
					id: string;
					type: string;
					prompt: string;
					lines: { text: string; right: boolean }[];
					why: string;
				}[];
			}
		>();
		let unchecked = 0;
		for (const p of allQuestions(meta)) {
			if (p.question.checked) continue;
			unchecked++;
			const g = groups.get(p.where) ?? {
				where: p.where,
				label: p.where === 'quiz' ? 'Final exam' : `Lesson ${lessonNo.get(p.where)} check`,
				questions: []
			};
			g.questions.push({
				id: p.question.id,
				type: p.question.type,
				prompt: p.question.prompt,
				lines: answerLines(p.question),
				why: p.question.why
			});
			groups.set(p.where, g);
		}
		courses.push({
			slug: d.slug,
			title: d.title,
			unchecked,
			groups: [...groups.values()],
			canEdit: can(locals.roles, 'training.edit')
		});
	}
	const waiting = courses.filter((c) => c.unchecked > 0);
	return {
		courses: waiting,
		total: waiting.reduce((n, c) => n + c.unchecked, 0)
	};
};

export const actions: Actions = {
	check: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'courses.review', url);
		const f = await request.formData();
		const slug = String(f.get('slug') ?? '');
		const doc = await courseDoc(env.DB, slug);
		const meta = doc && doc.status !== 'archived' ? reviewMeta(doc) : null;
		if (!doc || !meta || !mayReview(locals.roles, meta))
			return fail(404, { message: 'There is no course at that address.' });
		const ids =
			f.get('all') === '1'
				? allQuestions(meta)
						.filter((p) => !p.question.checked)
						.map((p) => p.question.id)
				: f.getAll('id').map(String);
		const r = await tickChecked(env.DB, slug, ids, rota, doc.updatedAt);
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	}
};
