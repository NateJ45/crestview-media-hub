// Courses and quizzes (an Academy view): every published course with your progress, the one to
// pick up again, your weekly rhythm and milestones. Only your own progress (locals.rota).
import { env } from 'cloudflare:workers';
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { loadCourses } from '#lib/server/academy.js';
import { teamLessonsSince } from '#lib/server/courses.js';
import { listPeople, listTraining } from '#lib/server/db.js';
import { trainingRow } from '#lib/server/training-paths.js';
import { milestones, rhythm, rhythmWords } from '#lib/learning-rhythm.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'guides.read', url);
	// Progress is keyed by rota name, or by sign-in id for someone off the rota (personKey).
	const rota = personKey(locals);
	depends('rota:data');
	const now = new Date();
	const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
	const [mine, teamMonth, people, training] = await Promise.all([
		loadCourses(env.DB, locals.roles, rota),
		teamLessonsSince(env.DB, monthStart),
		listPeople(env.DB),
		listTraining(env.DB)
	]);
	const { courses, marks, tries, progress, list, resume } = mine;
	return {
		courses: list,
		resume,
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
