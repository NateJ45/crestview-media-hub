// One lesson: its guide's text, parsed here so the browser only renders it, any Churchfront
// videos, and "Mark done, next lesson". Ticks are yours only (locals.rota).
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { answersFrom, beingChecked, doneParam, lessonSlug, publicCheck } from '#lib/courses.js';
import { parseWiki } from '#lib/editor/markdown.js';
import { lessonTrainer, mayOpenTrainers } from '#lib/trainers.js';
import { requireAcademy, requireNotActing } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import {
	attempts,
	lessonMarks,
	lessonTitles,
	liveCourse,
	liveCourseFor,
	markLesson,
	checkSeed,
	submitCheck
} from '#lib/server/courses.js';
import { readingOf } from '#lib/server/reading.js';
import { assetIdsIn, assetSizes, getPageBySlug } from '#lib/server/wiki.js';
import { canEditGuideIn } from '#lib/worship-access.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireAcademy(locals, url);
	const rota = personKey(locals);
	depends('rota:data');
	// "Edit this lesson" publishes its words in place (wiki/edit-here.svelte.ts).
	depends('guide:words');
	// The course and the reader's own ticks, tries and the lesson titles do not depend on each
	// other: one round, not four (docs/PERFORMANCE.md "Academy and guides, 2026-12-05"). The
	// course guard still decides everything below: nothing is returned before it passes.
	const [course, allMarks, titles, tries] = await Promise.all([
		liveCourseFor(env.DB, locals.roles, params.course),
		lessonMarks(env.DB, rota),
		lessonTitles(env.DB),
		attempts(env.DB, rota)
	]);
	if (!course) error(404, 'That course is not open at the moment.');
	const i = course.meta.lessons.findIndex((l) => l.id === params.lesson);
	if (i < 0) error(404, 'That lesson is no longer in the course.');
	const lesson = course.meta.lessons[i];
	const page =
		(await getPageBySlug(env.DB, lesson.guide)) ??
		(await getPageBySlug(env.DB, lessonSlug(course.slug, lesson.id)));
	if (!page) error(404, 'The text for this lesson is missing. Tell a leader.');
	// Your place in the text and the picture sizes both need the page: one more round.
	const [reading, sizes] = await Promise.all([
		readingOf(env.DB, rota, page.id).catch(() => null),
		assetSizes(env.DB, assetIdsIn(page.body))
	]);
	const marks = allMarks.filter((m) => m.course === course.slug);
	const done = new Set(marks.map((m) => m.lessonId));
	const next = course.meta.lessons[i + 1];
	const prev = course.meta.lessons[i - 1];
	// The whole course as an outline beside the text (wide screens): every lesson with your own
	// tick, then the final exam with your own best. Your own numbers only.
	const myTries = tries.filter((a) => a.course === course.slug);
	return {
		outline: {
			lessons: course.meta.lessons.map((x, k) => ({
				id: x.id,
				n: k + 1,
				title:
					(titles.get(x.guide) ?? titles.get(lessonSlug(course.slug, x.id)))?.title ??
					`Lesson ${k + 1}`,
				minutes: x.minutes,
				done: done.has(x.id)
			})),
			exam: {
				passed: myTries.some((a) => a.passed),
				best: myTries.length ? Math.max(...myTries.map((a) => a.score)) : null,
				questions: course.meta.quiz.draw ?? course.meta.quiz.questions.length,
				passMark: course.meta.quiz.passMark
			}
		},
		course: { slug: course.slug, title: course.title, job: course.meta.job ?? '' },
		// A lesson's words are a guide page: the same people may change them as in the full editor.
		canEdit: canEditGuideIn(locals.roles, page.area),
		// A lesson can read straight from a library guide: then a change shows in both.
		alsoGuide: page.area !== 'course',
		check: publicCheck(lesson, checkSeed(rota, course.slug, lesson.id)),
		beingChecked: beingChecked(course.meta),
		lesson: {
			id: lesson.id,
			n: i + 1,
			of: course.meta.lessons.length,
			title: page.title,
			summary: page.summary,
			minutes: lesson.minutes,
			links: lesson.links,
			pageId: page.id,
			done: done.has(lesson.id)
		},
		doc: parseWiki(page.body),
		// Your own reading of this lesson: the percent and "Pick up where you left off".
		reading,
		// One "Open the ... trainer" link beside a lesson about a trainer's screen (never in its text).
		trainer: mayOpenTrainers(locals.roles)
			? lessonTrainer(course.meta.job ?? null, page.title, page.body)
			: null,
		sizes,
		doneCount: done.size,
		justDone: doneParam(url, course.meta.lessons.length),
		prev: prev ? { id: prev.id, n: i } : null,
		next: next ? { id: next.id, n: i + 2 } : null
	};
};

export const actions: Actions = {
	check: async ({ locals, url, params, request }) => {
		requireAcademy(locals, url);
		// Lesson checks are the child's own (reading still counts when a guardian looks).
		requireNotActing(locals);
		const rota = personKey(locals);
		if (!(await liveCourseFor(env.DB, locals.roles, params.course)))
			error(404, 'That course is not open at the moment.');
		const answers = answersFrom(await request.formData());
		const r = await submitCheck(env.DB, rota, params.course, params.lesson, answers);
		if (!r.ok) return fail(r.status, { message: r.message });
		return { marked: r.marked, ticked: r.ticked };
	},
	mark: async ({ locals, url, params, request }) => {
		requireAcademy(locals, url);
		const rota = personKey(locals);
		if (!(await liveCourseFor(env.DB, locals.roles, params.course)))
			error(404, 'That course is not open at the moment.');
		const f = await request.formData();
		// The lesson foot puts done and go in the action's address; form fields also work.
		const done = (url.searchParams.get('done') ?? f.get('done')) !== '0';
		const r = await markLesson(env.DB, rota, params.course, params.lesson, done);
		if (!r.ok) return fail(r.status, { message: r.message });
		const go = String(url.searchParams.get('go') ?? f.get('go') ?? '');
		if (done && go) {
			const course = await liveCourse(env.DB, params.course);
			const ok = go === 'quiz' || course?.meta.lessons.some((l) => l.id === go);
			// ?done=<n> tells the next page to show the "Lesson n done" card.
			const n = (course?.meta.lessons.findIndex((l) => l.id === params.lesson) ?? -1) + 1;
			if (ok) redirect(303, `/my/learn/c/${params.course}/${go}${n ? `?done=${n}` : ''}`);
		}
		return { ok: true, message: r.message };
	}
};
