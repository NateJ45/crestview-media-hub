// The Academy's reads: the courses this person may see with their own progress (shared by the
// Academy home and the Courses view), and the home's extras. Only ever the reader's own
// progress; worship-only readers get their courses and the guides, nothing from the rota.
import { TRAINING_INFO, TRAINING_JOBS, type TrainingJob } from '#lib/admin-info.js';
import type { AnyRole } from '#lib/capabilities.js';
import { jobInUse } from '#lib/catalog.js';
import { guideJobs } from '#lib/academy-library.js';
import { courseTeam, coursesForJob } from '#lib/courses.js';
import { courseMarks, pathProgress, type GuideStep } from '#lib/training-paths.js';
import { fixesFor, TROUBLESHOOTING_HREF } from '#lib/team-morning.js';
import type { JobTone } from '#lib/team.js';
import type { WikiPageSummary } from '#lib/wiki/types.js';
import {
	attempts,
	courseVisibleTo,
	lessonMarks,
	lessonTitles,
	liveCourses,
	passedCourses,
	progressByCourse
} from './courses.js';
import { listPeople, listTraining } from './db.js';
import { jobPaths } from './people-profile.js';
import { livePath, livePaths, progressFor, trainingRow } from './training-paths.js';
import { listPages } from './wiki.js';

export async function loadCourses(db: D1Database, roles: readonly AnyRole[], person: string) {
	const [all, marks, tries] = await Promise.all([
		liveCourses(db),
		lessonMarks(db, person),
		attempts(db, person)
	]);
	// Someone with only a worship role sees the worship courses; the team sees them all.
	const courses = all.filter((c) => courseVisibleTo(roles, c));
	const progress = progressByCourse(courses, marks, tries, person);
	const list = courses.map((c) => ({
		slug: c.slug,
		title: c.title,
		summary: c.meta.summary,
		level: c.meta.level,
		lessons: c.meta.lessons.length,
		minutes: c.meta.lessons.reduce((s, l) => s + l.minutes, 0),
		job: c.meta.job ?? null,
		tone: c.meta.job ? (TRAINING_INFO[c.meta.job].tone as JobTone) : null,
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
	const going = list
		.filter((c) => c.progress.state === 'started' || c.progress.state === 'lessons-done')
		.sort((a, b) => lastTouch(b.slug).localeCompare(lastTouch(a.slug)))[0];
	// The next lesson's title comes from its guide (read once, and only when there is one).
	const nextGuide = going?.progress.nextId
		? courses
				.find((c) => c.slug === going.slug)
				?.meta.lessons.find((l) => l.id === going.progress.nextId)?.guide
		: undefined;
	const titles = going ? await lessonTitles(db) : null;
	const nextTitle = nextGuide ? (titles?.get(nextGuide)?.title ?? null) : null;
	// What the next lesson covers and what is still to go, so the lead card says something true
	// under the title instead of standing empty (polish 2026-12-05).
	const goingLessons = going
		? (courses.find((c) => c.slug === going.slug)?.meta.lessons ?? [])
		: [];
	const doneIds = new Set(
		marks.filter((m) => going && m.course === going.slug).map((m) => m.lessonId)
	);
	const nextLesson = goingLessons.find((l) => l.id === going?.progress.nextId);
	type Step = { title: string; minutes: number; state: 'done' | 'next' | 'todo' };
	const outline: Step[] = goingLessons.map((l) => ({
		title: titles?.get(l.guide)?.title ?? 'A lesson',
		minutes: l.minutes,
		state: doneIds.has(l.id) ? 'done' : l.id === nextLesson?.id ? 'next' : 'todo'
	}));
	// The final exam closes every course: it is the last step of the outline.
	if (going) outline.push({ title: 'Final exam', minutes: 0, state: nextLesson ? 'todo' : 'next' });
	const resume = going
		? {
				slug: going.slug,
				title: going.title,
				/** The course's job, for its drawing (none: a course for everyone). */
				tone: going.tone,
				/** When it was last touched, so "Hop back in" can pick it or a guide, newest first. */
				at: lastTouch(going.slug),
				done: going.progress.done,
				total: going.progress.total,
				href: going.progress.nextId
					? `/my/learn/c/${going.slug}/${going.progress.nextId}`
					: `/my/learn/c/${going.slug}/quiz`,
				next: going.progress.nextId ? 'Next lesson' : 'Take the final exam',
				/** The lesson the button opens (null when the quiz is next). */
				nextTitle: going.progress.nextId ? (nextTitle ?? 'Next lesson') : null,
				/** The next lesson's own summary (its guide's), and its minutes. */
				nextSummary: (nextGuide && titles?.get(nextGuide)?.summary) || '',
				nextMinutes: nextLesson?.minutes ?? 0,
				/** The course in order (lessons, then the final exam), each done, next or to do. */
				outline
			}
		: null;
	return { courses, marks, tries, progress, list, resume };
}

/** The guide section of each training job (slugs are permanent). */
const GUIDE_SECTION: Record<TrainingJob, string> = {
	camera: 'cameras',
	sound: 'sound',
	pro: 'slides',
	stream: 'stream',
	photo: 'creative',
	video: 'creative'
};

/**
 * The guide "Read our ProPresenter guide" means while no leader has picked one: the job's own
 * guide section, else its only guide that is not a quick fix. '' when there is no one answer.
 */
export function jobGuide(job: TrainingJob, pages: readonly WikiPageSummary[]): string {
	const live = pages.filter((p) => p.area !== 'course' && !p.archivedAt);
	if (live.some((p) => p.slug === GUIDE_SECTION[job])) return GUIDE_SECTION[job];
	const own = live.filter((p) => p.area !== 'troubleshooting' && guideJobs(p).includes(job));
	return own.length === 1 ? own[0].slug : '';
}

/**
 * The step of a learning path this guide is, for somebody who is not Trained on that job: reading it
 * can finish the step, however they came to it. Only the guide's own jobs are looked at, so it is a
 * small read or two and never every path. `mine` says they are on that path already; anybody else
 * is offered the step only when they came from the path itself (the page knows).
 */
export async function guideStep(
	db: D1Database,
	person: string,
	guide: Pick<WikiPageSummary, 'slug' | 'jobs'>,
	pages: readonly WikiPageSummary[]
): Promise<GuideStep | null> {
	const jobs = guideJobs(guide).filter((j) => jobInUse(j));
	if (!person || !jobs.length) return null;
	const [people, training, ticks, passed, paths] = await Promise.all([
		listPeople(db),
		listTraining(db),
		progressFor(db, person),
		passedCourses(db, person),
		Promise.all(jobs.map((j) => livePath(db, j)))
	]);
	const me = people.find((p) => p.rota === person);
	const row = me ? trainingRow(training, me) : undefined;
	const found = paths.flatMap((path): GuideStep[] => {
		const level = String(row?.[path.job] ?? '')
			.trim()
			.toLowerCase();
		const at = path.steps.findIndex(
			(s) => s.kind === 'guide' && (s.ref || jobGuide(path.job, pages)) === guide.slug
		);
		if (at < 0 || level === 'trained') return [];
		const { id, title } = path.steps[at];
		const marks = [...ticks.filter((m) => m.job === path.job), ...courseMarks(path.steps, passed)];
		return [
			{
				job: path.job,
				id,
				title,
				n: at + 1,
				total: path.steps.length,
				done: marks.some((m) => m.stepId === id),
				next: pathProgress(path.steps, [...marks, { stepId: id }]).next?.title ?? '',
				mine: level === 'training' || marks.length > 0
			}
		];
	});
	// A path they are on first, then one where this is still to do.
	return (
		found.sort((a, b) => Number(b.mine) - Number(a.mine) || Number(a.done) - Number(b.done))[0] ??
		null
	);
}

export interface AcademyJob {
	job: TrainingJob;
	label: string;
	tone: JobTone;
	level: string;
	done: number;
	total: number;
	/** The next step's title and its place in the path; '' and 0 when every step is ticked. */
	next: string;
	at: number;
	/** On the Training tab as learning or trained, or a step already ticked. */
	mine: boolean;
	guideHref: string | null;
	courses: { slug: string; title: string; passed: boolean }[];
}

/** Every job's path with this person's progress, theirs first. Team members only. */
export async function academyJobs(
	db: D1Database,
	rota: string,
	pages: WikiPageSummary[],
	courses: Awaited<ReturnType<typeof loadCourses>>['list']
): Promise<AcademyJob[]> {
	const [people, training, paths, marks, passed] = await Promise.all([
		listPeople(db),
		listTraining(db),
		livePaths(db),
		progressFor(db, rota),
		passedCourses(db, rota)
	]);
	const me = people.find((p) => p.rota === rota);
	const row = me ? trainingRow(training, me) : undefined;
	const levels = Object.fromEntries(TRAINING_JOBS.map((j) => [j, row?.[j] ?? '']));
	return jobsFrom(jobPaths(paths, marks, levels, passed), pages, courses);
}

/**
 * The Academy's job rows from job paths already worked out (the XP read has them), so the
 * home does not read people, training, paths, marks and passed courses a second time.
 */
export function jobsFrom(
	jobPathList: ReturnType<typeof jobPaths>,
	pages: WikiPageSummary[],
	courses: Awaited<ReturnType<typeof loadCourses>>['list']
): AcademyJob[] {
	const slugs = new Set(pages.map((p) => p.slug));
	return jobPathList
		.filter((p) => jobInUse(p.job))
		.map((p) => ({
			job: p.job,
			label: p.label,
			tone: p.tone as JobTone,
			level: p.level,
			done: p.done,
			total: p.total,
			next: p.steps.find((s) => s.id === p.nextId)?.title ?? '',
			at: p.steps.findIndex((s) => s.id === p.nextId) + 1,
			mine: p.level === 'Training' || p.level === 'Trained' || p.done > 0,
			guideHref: slugs.has(GUIDE_SECTION[p.job]) ? `/wiki/${GUIDE_SECTION[p.job]}` : null,
			courses: coursesForJob(courses, p.job).map((c) => ({
				slug: c.slug,
				title: c.title,
				passed: c.progress.passed
			}))
		}))
		.sort((a, b) => Number(b.mine) - Number(a.mine));
}

/** What a passed exam leads on to: one line, and the button that goes there. */
export interface AfterPass {
	line: string;
	go: string;
	href: string;
}

/**
 * The next step of the learning path this course belongs to (a path they are on first, never one
 * they are Trained on), else another course for the same job they have not passed, else null. Pure.
 */
export function afterPass(slug: string, jobs: readonly AcademyJob[]): AfterPass | null {
	const on = jobs.filter((j) => j.courses.some((c) => c.slug === slug));
	const open = on.filter((j) => j.level !== 'Trained' && j.next);
	const step = open.find((j) => j.mine) ?? open[0];
	if (step)
		return {
			line: `Next on ${step.mine ? 'your' : 'the'} ${step.label} path: ${step.next}`,
			go: `Open step ${step.at} of ${step.total}`,
			href: `/my/learn/paths?job=${step.job}`
		};
	const more = on.flatMap((j) => j.courses).find((c) => !c.passed && c.slug !== slug);
	return more
		? {
				line: `Next course: ${more.title}`,
				go: 'Open the course',
				href: `/my/learn/c/${more.slug}`
			}
		: null;
}

/**
 * The guides side of the home: how many there are, the quick fixes (for your jobs when we
 * know them, else the first troubleshooting guides) and what changed lately.
 */
export async function academyGuides(
	db: D1Database,
	tones: JobTone[],
	/** The live pages, when the caller has them already. */
	live?: WikiPageSummary[]
) {
	// Course lessons are read from their course, so they are not counted as guides.
	const pages = (live ?? (await listPages(db))).filter((p) => p.area !== 'course');
	const slugs = new Set(pages.map((p) => p.slug));
	const mine = fixesFor(tones).filter((f) => slugs.has(f.href.replace('/wiki/', '')));
	const trouble = pages.filter(
		(p) => p.area === 'troubleshooting' && p.slug.startsWith('troubleshooting/')
	);
	return {
		pages,
		count: pages.length,
		fixCount: trouble.length,
		fixes: mine.length
			? mine
			: trouble.slice(0, 3).map((p) => ({ title: p.title, href: `/wiki/${p.slug}` })),
		troubleHref: slugs.has('troubleshooting') ? TROUBLESHOOTING_HREF : '/wiki',
		recent: [...pages]
			.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
			.slice(0, 4)
			.map((p) => ({ slug: p.slug, title: p.title, updatedAt: p.updatedAt }))
	};
}
