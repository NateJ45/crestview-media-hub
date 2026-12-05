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
import { can } from '#lib/capabilities.js';
import { DRILLS } from '#lib/practice/drills.js';
import { isRead, kindTotals, overall, readWord } from '#lib/reading.js';
import { drillResults } from '#lib/server/practice.js';
import { readingFor } from '#lib/server/reading.js';
import { listPages } from '#lib/server/wiki.js';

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

/**
 * "What you have done" on Progress (docs/REFERENCE.md "Reading progress"): per kind of content, how much
 * of it this person has done and what is left, with up to three things to do next (a guide you
 * were part way through first). Own numbers only; a kind the person cannot open is left out.
 */
export async function loadWhatsDone(db: D1Database, roles: readonly AnyRole[], person: string) {
	const guidesOn = can(roles, 'guides.read');
	const practiceOn = can(roles, 'practice.play');
	const [mine, pages, reading, drills] = await Promise.all([
		loadCourses(db, roles, person),
		guidesOn ? listPages(db) : Promise.resolve([]),
		guidesOn ? readingFor(db, person) : Promise.resolve(null),
		practiceOn ? drillResults(db, person) : Promise.resolve([])
	]);
	const guides = pages.filter((p) => p.area !== 'course' && !p.archivedAt);
	const readOf = (id: string) => reading?.byPage.get(id);
	const guidesRead = guides.filter((g) => isRead(readOf(g.id))).length;
	const lessons = mine.list.reduce(
		(n, c) => ({ done: n.done + c.progress.done, total: n.total + c.progress.total }),
		{ done: 0, total: 0 }
	);
	const passed = mine.list.filter((c) => c.progress.passed).length;
	const drillsPassed = drills.filter((d) => d.firstPassAt).length;
	const rows = kindTotals([
		{ id: 'guide', label: 'Guides read', done: guidesRead, total: guides.length },
		{ id: 'lesson', label: 'Course lessons done', ...lessons },
		{ id: 'course', label: 'Courses passed', done: passed, total: mine.list.length },
		{
			id: 'practice',
			label: 'Practice drills passed',
			done: drillsPassed,
			total: practiceOn ? DRILLS.length : 0
		}
	]);
	// Next up: guides you were part way through (newest first), then ones not begun, in order.
	const started = (reading?.list ?? [])
		.filter((r) => r.percent > 0 && !isRead(r))
		.map((r) => guides.find((g) => g.id === r.pageId))
		.filter((g): g is (typeof guides)[number] => !!g);
	const fresh = guides.filter((g) => !readOf(g.id));
	const next = [...started, ...fresh].slice(0, 3).map((g) => ({
		title: g.title,
		href: `/wiki/${g.slug}`,
		word: readWord(readOf(g.id))
	}));
	return { rows, overall: overall(rows), next };
}
