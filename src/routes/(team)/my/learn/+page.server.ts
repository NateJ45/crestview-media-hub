// Courses home: every published course with your progress, the one to pick up again, and the
// way into Churchfront. Only your own progress (locals.rota). Old ?job= links go to the paths.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
import { can } from '#lib/capabilities.js';
import { courseTeam } from '#lib/courses.js';
import { LEARN_TABS } from '#lib/team.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import {
	attempts,
	courseVisibleTo,
	lessonMarks,
	liveCourses,
	progressByCourse,
	teamLessonsSince
} from '#lib/server/courses.js';
import { listPeople, listTraining } from '#lib/server/db.js';
import { trainingRow } from '#lib/server/training-paths.js';
import { milestones, rhythm, rhythmWords } from '#lib/learning-rhythm.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const job = url.searchParams.get('job');
	if (job) redirect(307, `/my/learn/paths?job=${encodeURIComponent(job)}`);
	requireCan(locals, 'guides.read', url);
	// Progress is keyed by rota name, or by sign-in id for someone off the rota (personKey).
	const rota = personKey(locals);
	depends('rota:data');
	const now = new Date();
	const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
	const [allCourses, marks, tries, teamMonth, people, training] = await Promise.all([
		liveCourses(env.DB),
		lessonMarks(env.DB, rota),
		attempts(env.DB, rota),
		teamLessonsSince(env.DB, monthStart),
		listPeople(env.DB),
		listTraining(env.DB)
	]);
	// Someone with only a worship role sees the worship courses; the team sees them all.
	const courses = allCourses.filter((c) => courseVisibleTo(locals.roles, c));
	const progress = progressByCourse(courses, marks, tries, rota);
	const list = courses.map((c) => ({
		slug: c.slug,
		title: c.title,
		summary: c.meta.summary,
		level: c.meta.level,
		lessons: c.meta.lessons.length,
		minutes: c.meta.lessons.reduce((s, l) => s + l.minutes, 0),
		tone: c.meta.job
			? (TRAINING_INFO[c.meta.job].tone as 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video')
			: null,
		jobLabel: c.meta.job ? TRAINING_INFO[c.meta.job].job : null,
		team: courseTeam(c.slug, c.meta.job, c.meta.team),
		progress: progress[c.slug]
	}));
	// The course touched most recently that is not passed yet.
	const lastTouch = (slug: string) =>
		[
			...marks.filter((m) => m.course === slug).map((m) => m.doneAt),
			...tries.filter((a) => a.course === slug).map((a) => a.at)
		]
			.sort()
			.at(-1) ?? '';
	const resume =
		list
			.filter((c) => c.progress.state === 'started' || c.progress.state === 'lessons-done')
			.sort((a, b) => lastTouch(b.slug).localeCompare(lastTouch(a.slug)))[0] ?? null;
	return {
		/** The views of Learn: a worship guest has no job paths, only courses and Churchfront. */
		tabs: LEARN_TABS.filter((t) => can(locals.roles, 'team.enter') || t.href !== '/my/learn/paths'),
		courses: list,
		resume: resume && {
			slug: resume.slug,
			title: resume.title,
			done: resume.progress.done,
			total: resume.progress.total,
			href: resume.progress.nextId
				? `/my/learn/c/${resume.slug}/${resume.progress.nextId}`
				: `/my/learn/c/${resume.slug}/quiz`,
			next: resume.progress.nextId ? 'Next lesson' : 'Take the quiz'
		},
		passed: list.filter((c) => c.progress.passed).length,
		// The weekly rhythm (lessons ticked and quizzes taken), your milestones, the team's month.
		rhythm: (() => {
			const weeks = rhythm([...marks.map((m) => m.doneAt), ...tries.map((a) => a.at)], now);
			return { weeks, words: rhythmWords(weeks) };
		})(),
		milestones: (() => {
			const me = people.find((p) => p.rota === rota);
			const row = me ? trainingRow(training, me) : undefined;
			const myJobs = TRAINING_JOBS.filter((j) => row?.[j] === 'Training' || row?.[j] === 'Trained');
			return milestones(
				courses.map((c) => ({ slug: c.slug, title: c.title, job: c.meta.job })),
				progress,
				marks[0]?.doneAt ?? null,
				myJobs
			);
		})(),
		teamMonth
	};
};
