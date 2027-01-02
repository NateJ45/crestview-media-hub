// Courses: documents of kind 'course' (meta = CourseMeta), lesson ticks (course_progress) and
// final exam draws and attempts (course_draws, course_attempts). The person is always locals.rota. Quizzes are marked here,
// against the live copy, never in the browser. Undone ticks are kept (undone_at), never deleted.
import {
	cleanCourseMeta,
	courseProgress,
	courseTeam,
	drawFits,
	drawQuestions,
	lessonSlug,
	markCheck,
	markQuiz,
	MAX_REVIEW_NOTE,
	allQuestions,
	questionSig,
	withChecked,
	withReview,
	type AttemptMark,
	type CourseMeta,
	type CourseProgress,
	type Marked
} from '#lib/courses.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import {
	getBySlug,
	getPublished,
	listDocuments,
	publish,
	saveDraft,
	type Doc
} from './documents.js';
import { listPages } from './wiki.js';

export const COURSE_KIND = 'course';

export interface LiveCourse {
	slug: string;
	title: string;
	meta: CourseMeta;
}

const toLive = (slug: string, title: string, meta: unknown): LiveCourse | null => {
	const r = cleanCourseMeta(meta);
	return r.ok ? { slug, title, meta: r.meta } : null;
};

const byOrder = (a: LiveCourse, b: LiveCourse) =>
	a.meta.order - b.meta.order || a.title.localeCompare(b.title);

/** Published courses as readers see them, in course order. A course whose meta no longer
 *  checks out is left off rather than shown broken. */
export async function liveCourses(db: D1Database): Promise<LiveCourse[]> {
	// Only the published columns: the course rows are about a megabyte each way (working copy and
	// published copy), and readers never need the working copy (docs/PERFORMANCE.md).
	const { results } = await db
		.prepare(
			`SELECT slug, published_title AS title, published_meta AS meta FROM documents
			 WHERE kind = ? AND status = 'published' AND published_at IS NOT NULL`
		)
		.bind(COURSE_KIND)
		.all<{ slug: string; title: string | null; meta: string | null }>();
	return results
		.map((r) => toLive(r.slug, r.title ?? '', parseMeta(r.meta)))
		.filter((c): c is LiveCourse => c !== null)
		.sort(byOrder);
}

/** As documents.ts reads meta: anything but a JSON object is `{}` (which then fails the check). */
function parseMeta(raw: string | null): unknown {
	if (!raw) return {};
	try {
		const v = JSON.parse(raw);
		return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
	} catch {
		return {};
	}
}

/** Published courses as "what's new" needs them: slug, title and when, no meta. */
export async function publishedCourseStamps(
	db: D1Database
): Promise<{ slug: string; title: string; at: string }[]> {
	const { results } = await db
		.prepare(
			`SELECT slug, published_title AS title, published_at AS at FROM documents
			 WHERE kind = ? AND status = 'published' AND published_at IS NOT NULL`
		)
		.bind(COURSE_KIND)
		.all<{ slug: string; title: string | null; at: string }>();
	return results.map((r) => ({ slug: r.slug, title: r.title ?? '', at: r.at }));
}

/**
 * Who may open a course. The team (people with Sundays) sees every course. Someone off the rota
 * sees only their own team's: worship roles the worship-team courses (`team: 'worship'`),
 * Creative roles the Creative-team courses (photo, video, social; `courses.creative`), and a
 * youth creator or approver the youth social courses (slug `youth-social-*`) plus the two
 * they lean on, Social media 101 and the church photo rules (consent and children), and
 * nothing else (YOUTH_ALSO).
 * Decided by capability, never by role name. A course without its slug can only be a worship one.
 */
/** The courses a youth creator or approver may open besides the `youth-social-*` ones. */
export const YOUTH_ALSO: readonly string[] = ['social-101', 'church-photo-rules'];

export function courseVisibleTo(
	roles: readonly AnyRole[],
	course: { slug?: string; meta: CourseMeta }
): boolean {
	if (can(roles, 'team.enter')) return true;
	if (course.meta.team === 'worship') return can(roles, 'worship.enter');
	const slug = course.slug;
	if (!slug) return false;
	if (/^youth-social-/.test(slug)) return can(roles, 'social.youth.make');
	if (YOUTH_ALSO.includes(slug) && can(roles, 'social.youth.make')) return true;
	return (
		courseTeam(slug, course.meta.job, course.meta.team ?? null) === 'creative' &&
		can(roles, 'courses.creative')
	);
}

/** `liveCourse`, but null for a course this person may not open (see courseVisibleTo). */
export async function liveCourseFor(
	db: D1Database,
	roles: readonly AnyRole[],
	slug: string
): Promise<LiveCourse | null> {
	const c = await liveCourse(db, slug);
	return c && courseVisibleTo(roles, c) ? c : null;
}

export async function liveCourse(db: D1Database, slug: string): Promise<LiveCourse | null> {
	const p = await getPublished(db, COURSE_KIND, slug);
	return p ? toLive(slug, p.title, p.meta) : null;
}

/** Every course for the editor's list, archived only on request. */
export const courseDocs = (db: D1Database, includeArchived = false): Promise<Doc[]> =>
	listDocuments(db, COURSE_KIND, { includeArchived });

export const courseDoc = (db: D1Database, slug: string) => getBySlug(db, COURSE_KIND, slug);

/** Lesson titles and summaries from their guides: slug -> {title, summary}. */
export async function lessonTitles(
	db: D1Database
): Promise<Map<string, { title: string; summary: string }>> {
	const pages = await listPages(db);
	return new Map(pages.map((p) => [p.slug, { title: p.title, summary: p.summary }]));
}

// ---- Progress -------------------------------------------------------------------------

export interface LessonMark {
	person: string;
	course: string;
	lessonId: string;
	doneAt: string;
}

export interface Attempt extends AttemptMark {
	person: string;
	course: string;
}

/** Lessons still counted as done. One person, or everyone (the coordinators' grid). */
export async function lessonMarks(db: D1Database, person?: string): Promise<LessonMark[]> {
	const st = db.prepare(
		`SELECT person, course, lesson_id, done_at FROM course_progress
		 WHERE undone_at IS NULL ${person ? 'AND person = ?' : ''} ORDER BY done_at`
	);
	const { results } = await (person ? st.bind(person) : st).all<{
		person: string;
		course: string;
		lesson_id: string;
		done_at: string;
	}>();
	return results.map((r) => ({
		person: r.person,
		course: r.course,
		lessonId: r.lesson_id,
		doneAt: r.done_at
	}));
}

export async function attempts(db: D1Database, person?: string): Promise<Attempt[]> {
	const st = db.prepare(
		`SELECT person, course, score, passed, at FROM course_attempts
		 ${person ? 'WHERE person = ?' : ''} ORDER BY at`
	);
	const { results } = await (person ? st.bind(person) : st).all<{
		person: string;
		course: string;
		score: number;
		passed: number;
		at: string;
	}>();
	return results.map((r) => ({
		person: r.person,
		course: r.course,
		score: r.score,
		passed: r.passed === 1,
		at: r.at
	}));
}

/** One person's progress in each course, keyed by course slug. */
export function progressByCourse(
	courses: LiveCourse[],
	marks: LessonMark[],
	tries: Attempt[],
	person: string
): Record<string, CourseProgress> {
	return Object.fromEntries(
		courses.map((c) => [
			c.slug,
			courseProgress(
				c.meta,
				marks.filter((m) => m.person === person && m.course === c.slug).map((m) => m.lessonId),
				tries.filter((a) => a.person === person && a.course === c.slug)
			)
		])
	);
}

/** Courses a person has passed (slugs). Learning-path `course` steps count these as done. */
export async function passedCourses(db: D1Database, person: string): Promise<Set<string>> {
	const { results } = await db
		.prepare(`SELECT DISTINCT course FROM course_attempts WHERE person = ? AND passed = 1`)
		.bind(person)
		.all<{ course: string }>();
	return new Set(results.map((r) => r.course));
}

/** The same for everybody, in one read: who has passed which courses. */
export async function passedByPerson(db: D1Database): Promise<Map<string, Set<string>>> {
	const { results } = await db
		.prepare(`SELECT DISTINCT person, course FROM course_attempts WHERE passed = 1`)
		.all<{ person: string; course: string }>();
	const out = new Map<string, Set<string>>();
	for (const r of results) out.set(r.person, (out.get(r.person) ?? new Set()).add(r.course));
	return out;
}

export type CourseOutcome =
	{ ok: true; message: string } | { ok: false; status: number; message: string };

/** Tick (or untick) one lesson of a published course for yourself. */
export async function markLesson(
	db: D1Database,
	person: string,
	course: string,
	lessonId: string,
	done: boolean,
	now = new Date(),
	/** Set only by submitCheck: a lesson with a check is ticked by passing it, not by reading. */
	byCheck = false
): Promise<CourseOutcome> {
	const c = await liveCourse(db, course);
	if (!c) return { ok: false, status: 404, message: 'That course is not open at the moment.' };
	const lesson = c.meta.lessons.find((l) => l.id === lessonId);
	if (!lesson)
		return { ok: false, status: 404, message: 'That lesson is no longer in the course.' };
	if (done && lesson.check && !byCheck)
		return {
			ok: false,
			status: 400,
			message: 'Answer the check at the end of the lesson to finish it.'
		};
	const at = now.toISOString();
	const have = await db
		.prepare(
			`SELECT id FROM course_progress WHERE person = ? AND course = ? AND lesson_id = ? AND undone_at IS NULL`
		)
		.bind(person, course, lessonId)
		.first<{ id: string }>();
	if (done && !have) {
		await db
			.prepare(
				`INSERT OR IGNORE INTO course_progress (id, person, course, lesson_id, done_at) VALUES (?, ?, ?, ?, ?)`
			)
			.bind(crypto.randomUUID(), person, course, lessonId, at)
			.run();
	}
	if (!done && have) {
		await db
			.prepare(`UPDATE course_progress SET undone_at = ? WHERE id = ?`)
			.bind(at, have.id)
			.run();
	}
	return { ok: true, message: done ? 'Lesson done.' : 'Tick taken off.' };
}

// ---- Final exam: draws and attempts ---------------------------------------------------

export interface Draw {
	id: string;
	ids: string[];
}

/**
 * The questions for this person's next exam attempt. The open (unused) draw is kept while it
 * still fits the course, so a reload shows the same questions; otherwise a fresh one is made.
 * The draw's id is also the seed that shuffles its order questions.
 */
export async function openDraw(
	db: D1Database,
	person: string,
	course: LiveCourse,
	now = new Date(),
	rand: () => number = Math.random
): Promise<Draw> {
	const open = await db
		.prepare(
			`SELECT id, questions FROM course_draws WHERE person = ? AND course = ? AND used_at IS NULL
			 ORDER BY created_at DESC LIMIT 1`
		)
		.bind(person, course.slug)
		.first<{ id: string; questions: string }>();
	if (open) {
		const ids = parseIds(open.questions);
		if (ids && drawFits(course.meta, ids)) return { id: open.id, ids };
	}
	const draw = { id: crypto.randomUUID(), ids: drawQuestions(course.meta, rand) };
	await db
		.prepare(
			`INSERT INTO course_draws (id, person, course, questions, created_at) VALUES (?, ?, ?, ?, ?)`
		)
		.bind(draw.id, person, course.slug, JSON.stringify(draw.ids), now.toISOString())
		.run();
	return draw;
}

function parseIds(raw: string | null): string[] | null {
	try {
		const v = JSON.parse(raw ?? '');
		return Array.isArray(v) && v.every((x) => typeof x === 'string') ? v : null;
	} catch {
		return null;
	}
}

export type QuizOutcome =
	{ ok: true; marked: Marked } | { ok: false; status: number; message: string };

const STALE =
	'Those questions are no longer the current set (the exam was taken or changed). Here is a fresh set.';

/**
 * Mark an exam attempt on the server against the live course. Only the questions of the
 * person's own unused draw are marked; the draw is then used up (a retry of the same submit
 * marks nothing twice) and the attempt keeps the ids it marked.
 */
export async function submitQuiz(
	db: D1Database,
	person: string,
	course: string,
	drawId: string,
	answers: Record<string, unknown>,
	now = new Date()
): Promise<QuizOutcome> {
	const c = await liveCourse(db, course);
	if (!c) return { ok: false, status: 404, message: 'That course is not open at the moment.' };
	if (!c.meta.quiz.questions.length)
		return { ok: false, status: 400, message: 'This course has no final exam yet.' };
	const draw = await db
		.prepare(
			`SELECT questions FROM course_draws WHERE id = ? AND person = ? AND course = ? AND used_at IS NULL`
		)
		.bind(drawId, person, course)
		.first<{ questions: string }>();
	const ids = draw ? parseIds(draw.questions) : null;
	if (!ids || !drawFits(c.meta, ids)) return { ok: false, status: 409, message: STALE };
	const at = now.toISOString();
	const used = await db
		.prepare(`UPDATE course_draws SET used_at = ? WHERE id = ? AND used_at IS NULL`)
		.bind(at, drawId)
		.run();
	if ((used.meta?.changes ?? 0) === 0) return { ok: false, status: 409, message: STALE };
	const marked = markQuiz(c.meta, answers, ids);
	const kept: Record<string, unknown> = {};
	for (const r of marked.results) if (r.chosen !== null) kept[r.id] = r.chosen;
	await db
		.prepare(
			`INSERT INTO course_attempts (id, person, course, score, passed, answers, drawn, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
		)
		.bind(
			crypto.randomUUID(),
			person,
			course,
			marked.score,
			marked.passed ? 1 : 0,
			JSON.stringify(kept),
			JSON.stringify(ids),
			at
		)
		.run();
	return { ok: true, marked };
}

// ---- Lesson checks --------------------------------------------------------------------

/** The seed that shuffles a lesson check's order questions for one person (stable on reload). */
export const checkSeed = (person: string, course: string, lesson: string) =>
	`${person}:${course}:${lesson}`;

export type CheckOutcome =
	{ ok: true; marked: Marked; ticked: boolean } | { ok: false; status: number; message: string };

/**
 * Mark a lesson check. Nothing about a try is stored; a pass (every question right) ticks the
 * lesson done. Go again at once, as often as you like.
 */
export async function submitCheck(
	db: D1Database,
	person: string,
	course: string,
	lessonId: string,
	answers: Record<string, unknown>,
	now = new Date()
): Promise<CheckOutcome> {
	const c = await liveCourse(db, course);
	if (!c) return { ok: false, status: 404, message: 'That course is not open at the moment.' };
	const lesson = c.meta.lessons.find((l) => l.id === lessonId);
	if (!lesson)
		return { ok: false, status: 404, message: 'That lesson is no longer in the course.' };
	if (!lesson.check) return { ok: false, status: 400, message: 'This lesson has no check.' };
	const marked = markCheck(lesson, answers);
	if (!marked.passed) return { ok: true, marked, ticked: false };
	const r = await markLesson(db, person, course, lessonId, true, now, true);
	if (!r.ok) return r;
	return { ok: true, marked, ticked: true };
}

// ---- Being checked: the review list ---------------------------------------------------

/** The course meta a reviewer works on: the working copy if it checks out, else the live one. */
export function reviewMeta(doc: Doc): CourseMeta | null {
	const w = cleanCourseMeta(doc.meta);
	if (w.ok) return w.meta;
	const p = doc.published ? cleanCourseMeta(doc.published.meta) : null;
	return p?.ok ? p.meta : null;
}

/**
 * Mark questions checked: a save of the working copy (with history). When the course was
 * live with no other unpublished changes, the tick goes live too, so the "being checked" line
 * goes away without anyone else's edits being published.
 */
export async function tickChecked(
	db: D1Database,
	slug: string,
	ids: string[],
	by: string,
	expectedUpdatedAt?: string,
	now = new Date()
): Promise<CourseOutcome> {
	const doc = await courseDoc(db, slug);
	if (!doc || doc.status === 'archived')
		return { ok: false, status: 404, message: 'There is no course at that address.' };
	const w = cleanCourseMeta(doc.meta);
	if (!w.ok)
		return {
			ok: false,
			status: 400,
			message: 'This course has unsaved problems in its editor. Fix them there first.'
		};
	const known = new Set(
		[...w.meta.quiz.questions, ...w.meta.lessons.flatMap((l) => l.check?.questions ?? [])].map(
			(q) => q.id
		)
	);
	const tick = ids.filter((id) => known.has(id));
	if (!tick.length)
		return { ok: false, status: 400, message: 'Those questions are no longer in the course.' };
	const goLive = doc.status === 'published' && !doc.hasChanges;
	const note = `Checked ${tick.length} question${tick.length === 1 ? '' : 's'}`;
	const saved = await saveDraft(
		db,
		doc.id,
		{
			title: doc.title,
			body: doc.body,
			meta: withChecked(w.meta, tick) as unknown as Record<string, unknown>,
			note,
			expectedUpdatedAt
		},
		by,
		now
	);
	if (!saved.ok)
		return {
			ok: false,
			status: saved.problem === 'conflict' ? 409 : 400,
			message:
				saved.problem === 'conflict'
					? 'Someone changed this course a moment ago. Reload to see it, then tick again.'
					: 'That could not be saved.'
		};
	if (goLive) await publish(db, doc.id, by, note, now);
	return {
		ok: true,
		message: goLive
			? `${note}. Volunteers see the change now.`
			: `${note}. It goes live with the course's next publish.`
	};
}

/**
 * "Needs a change": a reviewer's short note on one question, kept on the question in the course
 * document (`review`), seen only in the course editor. The question stays unchecked. Saved like a
 * tick (history, and live when nothing else waits) with a revision note that never holds the
 * note's words. `by` is the reviewer's first name. An empty note clears it.
 */
export async function requestChange(
	db: D1Database,
	slug: string,
	id: string,
	noteText: string,
	by: string,
	expectedUpdatedAt?: string,
	now = new Date()
): Promise<CourseOutcome> {
	const note = noteText.replace(/\s+/g, ' ').trim();
	if (note.length > MAX_REVIEW_NOTE)
		return {
			ok: false,
			status: 400,
			message: `Keep the note under ${MAX_REVIEW_NOTE} letters.`
		};
	const doc = await courseDoc(db, slug);
	if (!doc || doc.status === 'archived')
		return { ok: false, status: 404, message: 'There is no course at that address.' };
	const w = cleanCourseMeta(doc.meta);
	if (!w.ok)
		return {
			ok: false,
			status: 400,
			message: 'This course has unsaved problems in its editor. Fix them there first.'
		};
	const q = allQuestions(w.meta).find((p) => p.question.id === id)?.question;
	if (!q) return { ok: false, status: 400, message: 'That question is no longer in the course.' };
	if (q.checked) return { ok: false, status: 400, message: 'That question is already checked.' };
	if (!note) return { ok: false, status: 400, message: 'Write a short note for the author first.' };
	const goLive = doc.status === 'published' && !doc.hasChanges;
	const revision = 'A reviewer asked for a change to a question';
	const saved = await saveDraft(
		db,
		doc.id,
		{
			title: doc.title,
			body: doc.body,
			meta: withReview(w.meta, id, {
				note,
				by: by.trim().split(/\s+/)[0] ?? '',
				at: now.toISOString(),
				sig: questionSig(q)
			}) as unknown as Record<string, unknown>,
			note: revision,
			expectedUpdatedAt
		},
		by,
		now
	);
	if (!saved.ok)
		return {
			ok: false,
			status: saved.problem === 'conflict' ? 409 : 400,
			message:
				saved.problem === 'conflict'
					? 'Someone changed this course a moment ago. Reload to see it, then try again.'
					: 'That could not be saved.'
		};
	if (goLive) await publish(db, doc.id, by, revision, now);
	return { ok: true, message: 'Sent to the course author as "Needs a change".' };
}

export { lessonSlug };

/** Lessons the whole team has finished since `since` (ISO). A count only, never who. */
export async function teamLessonsSince(db: D1Database, since: string): Promise<number> {
	const r = await db
		.prepare(`SELECT count(*) AS n FROM course_progress WHERE undone_at IS NULL AND done_at >= ?`)
		.bind(since)
		.first<{ n: number }>();
	return r?.n ?? 0;
}
