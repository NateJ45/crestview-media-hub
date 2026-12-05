// Home module 3, "Pick up where you left off" (docs/TEAMS-PLAN.md, docs/REFERENCE.md "Home base"): the
// loader side. The Academy pages post where the person is (`POST /my/learn/mark`), this stores
// it as the `resume` home mark and turns it back into a card ONLY while the thing is unfinished,
// checked against course_progress, course_attempts, course_draws (unused), practice_results
// and training_progress. The person is always `personKey(locals)`. Nothing here expires, counts
// down or takes XP away; reading never throws (home must draw without it).
import { can, type AnyRole } from '#lib/capabilities.js';
import { courseProgress, type CourseProgress } from '#lib/courses.js';
import { TRAINERS } from '#lib/trainers.js';
import { DRILLS, drillById } from '#lib/practice/drills.js';
import { formatResume, parseResume, type ResumeRef } from '#lib/home/resume.js';
import type { NextOffer, ResumeItem } from '#lib/home/types.js';
import {
	attempts,
	courseVisibleTo,
	lessonMarks,
	lessonTitles,
	liveCourses,
	type LiveCourse
} from './courses.js';
import { getMark, moveMarkForward } from './home-marks.js';

export interface ResumeCtx {
	/** `personKey(locals)`. */
	person: string;
	roles: readonly AnyRole[];
}

/** The Practice drill each trainer's "Check yourself" saves its result under. */
const TRAINER_DRILL = {
	desk: 'find-the-control',
	slides: 'screens-on-cue',
	stream: 'stream-check'
} as const;

const lessonHref = (course: string, lesson: string) => `/my/learn/c/${course}/${lesson}`;
const examHref = (course: string) => `/my/learn/c/${course}/quiz`;

interface Progress {
	courses: LiveCourse[];
	byCourse: Map<string, CourseProgress>;
	doneIds: Map<string, Set<string>>;
}

async function progressOf(db: D1Database, c: ResumeCtx): Promise<Progress> {
	const [all, marks, tries] = await Promise.all([
		liveCourses(db),
		lessonMarks(db, c.person),
		attempts(db, c.person)
	]);
	const courses = all.filter((x) => courseVisibleTo(c.roles, x));
	const doneIds = new Map<string, Set<string>>();
	for (const m of marks) {
		const set = doneIds.get(m.course) ?? new Set<string>();
		set.add(m.lessonId);
		doneIds.set(m.course, set);
	}
	const byCourse = new Map(
		courses.map((x) => [
			x.slug,
			courseProgress(
				x.meta,
				doneIds.get(x.slug) ?? [],
				tries.filter((t) => t.course === x.slug)
			)
		])
	);
	return { courses, byCourse, doneIds };
}

/**
 * The card for a reference, or null when it cannot be one: not visible to this person, gone,
 * or already finished. A drill or trainer is finished by any result for it.
 */
export async function resumeItemFor(
	db: D1Database,
	c: ResumeCtx,
	ref: ResumeRef
): Promise<ResumeItem | null> {
	if (ref.kind === 'lesson' || ref.kind === 'exam') {
		const p = await progressOf(db, c);
		const course = p.courses.find((x) => x.slug === ref.course);
		const prog = p.byCourse.get(ref.course);
		if (!course || !prog || prog.passed) return null;
		const progress = { done: prog.done, total: prog.total };
		if (ref.kind === 'exam') {
			const open = await db
				.prepare(
					`SELECT 1 AS n FROM course_draws WHERE person = ? AND course = ? AND used_at IS NULL LIMIT 1`
				)
				.bind(c.person, ref.course)
				.first<{ n: number }>();
			if (!open) return null;
			return {
				kind: 'exam',
				title: `${course.title} final`,
				where: course.title,
				href: examHref(course.slug),
				progress
			};
		}
		const lesson = course.meta.lessons.find((l) => l.id === ref.lesson);
		if (!lesson || p.doneIds.get(course.slug)?.has(lesson.id)) return null;
		const titles = await lessonTitles(db);
		return {
			kind: 'lesson',
			title: titles.get(lesson.guide)?.title ?? 'Lesson',
			where: course.title,
			href: lessonHref(course.slug, lesson.id),
			progress
		};
	}
	if (!can(c.roles, 'practice.play')) return null;
	if (ref.kind === 'drill') {
		const drill = drillById(ref.drill);
		if (!drill || drill.href) return null;
		const played = await db
			.prepare(`SELECT 1 AS n FROM practice_results WHERE person = ? AND drill = ?`)
			.bind(c.person, drill.id)
			.first<{ n: number }>();
		if (played) return null;
		return {
			kind: 'drill',
			title: drill.title,
			where: 'Practice',
			href: `/my/learn/practice/${drill.id}`,
			progress: null
		};
	}
	const trainer = TRAINERS.find((t) => t.id === ref.trainer);
	if (!trainer) return null;
	const result = await db
		.prepare(`SELECT 1 AS n FROM practice_results WHERE person = ? AND drill = ?`)
		.bind(c.person, TRAINER_DRILL[trainer.id])
		.first<{ n: number }>();
	if (result) return null;
	return {
		kind: 'trainer',
		title: trainer.title,
		where: 'Trainer',
		href: trainer.href,
		progress: null
	};
}

/**
 * Store where the person is. Only a real, visible, unfinished thing is stored; anything else is
 * ignored (a re-read of a finished lesson must not become "resume"). Returns whether it was saved.
 */
export async function markResume(
	db: D1Database,
	c: ResumeCtx,
	value: unknown,
	now = new Date()
): Promise<boolean> {
	if (!c.person) return false;
	const ref = parseResume(value);
	if (!ref) return false;
	const item = await resumeItemFor(db, c, ref).catch(() => null);
	if (!item) return false;
	const v = formatResume(ref);
	// Light rate limit: the same place again within a minute is not written twice.
	const cur = await getMark(db, c.person, 'resume');
	if (cur && cur.value === v && now.getTime() - Date.parse(cur.at) < RATE_MS) return false;
	return moveMarkForward(db, c.person, 'resume', v, now);
}

const RATE_MS = 60_000;

/** The hide mark's value: this item as it was last opened, so opening it again brings it back. */
const hideKey = (m: { value: string; at: string }) => `${m.value}@${m.at}`;

/** "Not now": hide the current resume item (and only it). No expiry, nothing deleted. */
export async function hideResume(db: D1Database, c: ResumeCtx, now = new Date()): Promise<boolean> {
	if (!c.person) return false;
	const cur = await getMark(db, c.person, 'resume');
	if (!cur) return false;
	return moveMarkForward(db, c.person, 'resume-hide', hideKey(cur), now);
}

export interface NextCtx extends ResumeCtx {
	/** The job path step from `nextLearningStep` (the page already has it), or null. */
	path: { title: string; label: string; job: string } | null;
	/** Hook for step 4c: courses for jobs the person said "I'm interested" in. */
	interests?: NextOffer[];
}

/** Every offer the person could be shown, unordered (`pickNexts` orders and trims). */
async function nextOffers(db: D1Database, c: NextCtx): Promise<NextOffer[]> {
	const offers: NextOffer[] = [];
	if (c.path) {
		offers.push({
			kind: 'path',
			text: c.path.title,
			meta: `Next in your ${c.path.label} path`,
			href: `/my/learn/paths?job=${encodeURIComponent(c.path.job)}`
		});
	}
	const p = await progressOf(db, c);
	const titles = await lessonTitles(db);
	for (const course of p.courses) {
		const prog = p.byCourse.get(course.slug)!;
		if (prog.state === 'started' && prog.nextId && !offers.some((o) => o.kind === 'lesson')) {
			const lesson = course.meta.lessons.find((l) => l.id === prog.nextId);
			if (lesson) {
				offers.push({
					kind: 'lesson',
					text: titles.get(lesson.guide)?.title ?? 'The next lesson',
					meta: `Next in ${course.title}`,
					href: lessonHref(course.slug, lesson.id)
				});
			}
		}
		if (prog.state === 'lessons-done' && !offers.some((o) => o.kind === 'exam')) {
			offers.push({
				kind: 'exam',
				text: `${course.title} final`,
				meta: 'Ready when you are',
				href: examHref(course.slug)
			});
		}
	}
	if (can(c.roles, 'practice.play')) {
		const played = await db
			.prepare(`SELECT drill FROM practice_results WHERE person = ?`)
			.bind(c.person)
			.all<{ drill: string }>();
		const have = new Set(played.results.map((r) => r.drill));
		const job = c.path?.job;
		const drill = DRILLS.find(
			(d) =>
				!d.href && !have.has(d.id) && !!job && (d.paths.includes(job) || d.paths.includes('all'))
		);
		if (drill) {
			offers.push({
				kind: 'drill',
				text: drill.title,
				meta: 'A drill for your job',
				href: `/my/learn/practice/${drill.id}`
			});
		}
	}
	offers.push(...(c.interests ?? []));
	return offers;
}

/** Module 3's data: the unfinished thing (if any) and the offers. Never throws. */
export async function loadResume(
	db: D1Database,
	c: NextCtx
): Promise<{ resume: ResumeItem | null; nexts: NextOffer[] }> {
	if (!c.person) return { resume: null, nexts: [] };
	let resume: ResumeItem | null = null;
	try {
		const mark = await getMark(db, c.person, 'resume');
		const ref = mark ? parseResume(mark.value) : null;
		if (mark && ref) {
			const hidden = await getMark(db, c.person, 'resume-hide');
			if (!hidden || hidden.value !== hideKey(mark)) resume = await resumeItemFor(db, c, ref);
		}
	} catch {
		resume = null;
	}
	let nexts: NextOffer[] = [];
	try {
		nexts = await nextOffers(db, c);
	} catch {
		nexts = [];
	}
	return { resume, nexts };
}
