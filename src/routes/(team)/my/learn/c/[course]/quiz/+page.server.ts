// The course quiz. The page gets the questions without answers (publicQuiz); the answers and
// the reasons come back only from the submit action, marked on the server and kept.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { answersFrom, beingChecked, doneParam, lessonsToRead, publicQuiz } from '#lib/courses.js';
import { academyJobs, afterPass, loadCourses } from '#lib/server/academy.js';
import { requireAcademy, requireNotActing } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import {
	attempts,
	lessonMarks,
	lessonTitles,
	liveCourseFor,
	openDraw,
	submitQuiz
} from '#lib/server/courses.js';
import { quizPassPoints } from '#lib/xp.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireAcademy(locals, url);
	const rota = personKey(locals);
	const course = await liveCourseFor(env.DB, locals.roles, params.course);
	if (!course) error(404, 'That course is not open at the moment.');
	const total = course.meta.lessons.length;
	const n = doneParam(url, total);
	// Your tries, your ticks and the attempt's own draw (a reload shows the same questions until
	// they are marked) are read together, after the course guard.
	const [allTries, allMarks, draw] = await Promise.all([
		attempts(env.DB, rota),
		lessonMarks(env.DB, rota),
		course.meta.quiz.questions.length ? openDraw(env.DB, rota, course) : null
	]);
	const tries = allTries.filter((a) => a.course === course.slug);
	const done = allMarks.filter((m) => m.course === course.slug).length;
	return {
		course: { slug: course.slug, title: course.title },
		quiz: publicQuiz(course.meta, draw?.ids, draw?.id ?? ''),
		drawId: draw?.id ?? '',
		beingChecked: beingChecked(course.meta),
		best: tries.length ? Math.max(...tries.map((t) => t.score)) : null,
		passed: tries.some((t) => t.passed),
		// Set by the redirect after the last lesson's "Mark done": the "Lesson n done" card.
		justDone: n ? { n, done, total } : null
	};
};

export const actions: Actions = {
	default: async ({ locals, url, params, request }) => {
		requireAcademy(locals, url);
		// A guardian looking at a child's hub never sits their exam (docs/GUARDIANS-PLAN.md).
		requireNotActing(locals);
		const rota = personKey(locals);
		if (!(await liveCourseFor(env.DB, locals.roles, params.course)))
			error(404, 'That course is not open at the moment.');
		const f = await request.formData();
		const answers = answersFrom(f);
		const drawId = String(f.get('draw') ?? '');
		// What this try earns, worked out before it is stored: only a first pass pays.
		const course = await liveCourseFor(env.DB, locals.roles, params.course);
		const before = (await attempts(env.DB, rota)).filter((a) => a.course === params.course);
		const lessons = (await lessonMarks(env.DB, rota)).filter((m) => m.course === params.course);
		const r = await submitQuiz(env.DB, rota, params.course, drawId, answers);
		if (!r.ok) return fail(r.status, { message: r.message });
		const xp = r.marked.passed
			? quizPassPoints({
					attempts: before.length,
					passedBefore: before.some((a) => a.passed),
					lessonsDone: lessons.length,
					lessonsTotal: course?.meta.lessons.length ?? 0
				})
			: 0;
		// The questions this try asked, as the browser may see them: the page data is already a fresh draw.
		const asked = course
			? publicQuiz(
					course.meta,
					r.marked.results.map((x) => x.id),
					drawId
				).questions
			: [];
		// After a miss: the lessons behind the missed questions that name one ("Read again").
		// Worked out only now, from the marked result; the page never holds a question's lesson.
		const toRead = course && !r.marked.passed ? lessonsToRead(course.meta, r.marked) : [];
		const titles = toRead.length ? await lessonTitles(env.DB) : null;
		const look = toRead.map(({ lesson, count }) => {
			const l = course!.meta.lessons.find((x) => x.id === lesson)!;
			return {
				href: `/my/learn/c/${params.course}/${lesson}`,
				title: titles?.get(l.guide)?.title ?? 'Lesson',
				count
			};
		});
		// After a pass: the next step of their path, or the next course. Team members only, and never a
		// reason for the result not to show.
		const next =
			r.marked.passed && locals.rota && can(locals.roles, 'team.enter')
				? await loadCourses(env.DB, locals.roles, rota)
						.then((c) => academyJobs(env.DB, locals.rota!, [], c.list))
						.then((jobs) => afterPass(params.course, jobs))
						.catch(() => null)
				: null;
		return { marked: r.marked, xp, asked, look, next };
	}
};
