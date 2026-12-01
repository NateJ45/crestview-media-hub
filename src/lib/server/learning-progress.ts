// Your weekly learning rhythm, your milestones and the team's month (counts only). Shown on
// Progress, the one place the Academy's numbers live (docs/ACADEMY-PLAN.md phase 2; it used
// to sit under the courses). Only the person's own progress (`person` is personKey).
import { TRAINING_JOBS } from '#lib/admin-info.js';
import { loadCourses } from '#lib/server/academy.js';
import { teamLessonsSince } from '#lib/server/courses.js';
import { listPeople, listTraining } from '#lib/server/db.js';
import { trainingRow } from '#lib/server/training-paths.js';
import { milestones, rhythm, rhythmWords } from '#lib/learning-rhythm.js';
import type { AnyRole } from '#lib/capabilities.js';

export async function loadLearningProgress(
	db: D1Database,
	roles: readonly AnyRole[],
	person: string,
	now = new Date()
) {
	const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
	const [mine, teamMonth, people, training] = await Promise.all([
		loadCourses(db, roles, person),
		teamLessonsSince(db, monthStart),
		listPeople(db),
		listTraining(db)
	]);
	const { courses, marks, tries, progress } = mine;
	const weeks = rhythm([...marks.map((m) => m.doneAt), ...tries.map((a) => a.at)], now);
	const me = people.find((p) => p.rota === person);
	const row = me ? trainingRow(training, me) : undefined;
	const myJobs = TRAINING_JOBS.filter((j) => row?.[j] === 'Training' || row?.[j] === 'Trained');
	return {
		hasCourses: courses.length > 0,
		rhythm: { weeks, words: rhythmWords(weeks) },
		milestones: milestones(
			courses.map((c) => ({ slug: c.slug, title: c.title, job: c.meta.job })),
			progress,
			marks[0]?.doneAt ?? null,
			myJobs
		),
		teamMonth
	};
}
