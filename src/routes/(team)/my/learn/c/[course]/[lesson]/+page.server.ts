// One lesson: its guide's text, parsed here so the browser only renders it, any Churchfront
// videos, and "Mark done, next lesson". Ticks are yours only (locals.rota).
import { env } from 'cloudflare:workers';
import { error, fail, redirect } from '@sveltejs/kit';
import { answersFrom, beingChecked, doneParam, lessonSlug, publicCheck } from '#lib/courses.js';
import { parseWiki } from '#lib/editor/markdown.js';
import { lessonTrainer, mayOpenTrainers } from '#lib/trainers.js';
import { requireAcademy } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import {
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
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireAcademy(locals, url);
	const rota = personKey(locals);
	depends('rota:data');
	const course = await liveCourseFor(env.DB, locals.roles, params.course);
	if (!course) error(404, 'That course is not open at the moment.');
	const i = course.meta.lessons.findIndex((l) => l.id === params.lesson);
	if (i < 0) error(404, 'That lesson is no longer in the course.');
	const lesson = course.meta.lessons[i];
	const page =
		(await getPageBySlug(env.DB, lesson.guide)) ??
		(await getPageBySlug(env.DB, lessonSlug(course.slug, lesson.id)));
	if (!page) error(404, 'The text for this lesson is missing. Tell a coordinator.');
	const reading = await readingOf(env.DB, rota, page.id).catch(() => null);
	const marks = (await lessonMarks(env.DB, rota)).filter((m) => m.course === course.slug);
	const done = new Set(marks.map((m) => m.lessonId));
	const next = course.meta.lessons[i + 1];
	const prev = course.meta.lessons[i - 1];
	// The next three lessons, with their titles, for the "Up next" list under the lesson.
	const titles = await lessonTitles(env.DB);
	const ahead = course.meta.lessons.slice(i + 1, i + 4);
	return {
		upNext: {
			lessons: ahead.map((x, k) => ({
				id: x.id,
				n: i + 2 + k,
				title: titles.get(x.guide)?.title ?? 'Lesson',
				minutes: x.minutes
			})),
			quiz: i + 4 >= course.meta.lessons.length
		},
		course: { slug: course.slug, title: course.title },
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
		sizes: await assetSizes(env.DB, assetIdsIn(page.body)),
		doneCount: done.size,
		justDone: doneParam(url, course.meta.lessons.length),
		prev: prev ? { id: prev.id, n: i } : null,
		next: next ? { id: next.id, n: i + 2 } : null
	};
};

export const actions: Actions = {
	check: async ({ locals, url, params, request }) => {
		requireAcademy(locals, url);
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
