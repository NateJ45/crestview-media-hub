// Courses home: every published course with your progress, the one to pick up again, and the
// way into Churchfront. Only your own progress (locals.rota). Old ?job= links go to the paths.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { TRAINING_INFO } from '#lib/admin-info.js';
import { requireCan } from '#lib/server/guards.js';
import { attempts, lessonMarks, liveCourses, progressByCourse } from '#lib/server/courses.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const job = url.searchParams.get('job');
	if (job) redirect(307, `/my/learn/paths?job=${encodeURIComponent(job)}`);
	const { rota } = requireCan(locals, 'guides.read', url);
	depends('rota:data');
	const [courses, marks, tries] = await Promise.all([
		liveCourses(env.DB),
		lessonMarks(env.DB, rota),
		attempts(env.DB, rota)
	]);
	const progress = progressByCourse(courses, marks, tries, rota);
	const list = courses.map((c) => ({
		slug: c.slug,
		title: c.title,
		summary: c.meta.summary,
		level: c.meta.level,
		lessons: c.meta.lessons.length,
		minutes: c.meta.lessons.reduce((s, l) => s + l.minutes, 0),
		tone: c.meta.job ? (TRAINING_INFO[c.meta.job].tone as 'sound' | 'pp' | 'stream' | 'cam') : null,
		jobLabel: c.meta.job ? TRAINING_INFO[c.meta.job].job : null,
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
		passed: list.filter((c) => c.progress.passed).length
	};
};
