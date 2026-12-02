// One course: its lessons with your ticks, your quiz scores, and where to carry on.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { TRAINING_INFO } from '#lib/admin-info.js';
import { beingChecked, courseProgress, lessonSlug } from '#lib/courses.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { attempts, lessonMarks, lessonTitles, liveCourseFor } from '#lib/server/courses.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	requireCan(locals, 'guides.read', url);
	const rota = personKey(locals);
	depends('rota:data');
	const course = await liveCourseFor(env.DB, locals.roles, params.course);
	if (!course) error(404, 'That course is not open at the moment.');
	const [marks, tries, titles] = await Promise.all([
		lessonMarks(env.DB, rota),
		attempts(env.DB, rota),
		lessonTitles(env.DB)
	]);
	const mine = marks.filter((m) => m.course === course.slug);
	const myTries = tries.filter((a) => a.course === course.slug);
	const done = new Map(mine.map((m) => [m.lessonId, m.doneAt]));
	const progress = courseProgress(course.meta, done.keys(), myTries);
	return {
		course: {
			slug: course.slug,
			title: course.title,
			summary: course.meta.summary,
			level: course.meta.level,
			tone: course.meta.job
				? (TRAINING_INFO[course.meta.job].tone as
						'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video')
				: null,
			jobLabel: course.meta.job ? TRAINING_INFO[course.meta.job].job : null,
			passMark: course.meta.quiz.passMark,
			questions: course.meta.quiz.draw ?? course.meta.quiz.questions.length,
			pool: course.meta.quiz.questions.length,
			beingChecked: beingChecked(course.meta)
		},
		lessons: course.meta.lessons.map((l, i) => {
			const t = titles.get(l.guide) ?? titles.get(lessonSlug(course.slug, l.id));
			return {
				id: l.id,
				n: i + 1,
				title: t?.title ?? `Lesson ${i + 1}`,
				summary: t?.summary ?? '',
				minutes: l.minutes,
				videos: l.links.length,
				doneAt: done.get(l.id) ?? null
			};
		}),
		progress,
		tries: myTries.map((a) => ({ score: a.score, passed: a.passed, at: a.at })).reverse()
	};
};
