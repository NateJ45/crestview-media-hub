// Courses: an ordered set of lessons (each lesson's text is a guide, slug learn/<course>/<id>)
// and a quiz at the end. Shape, cleaning, progress and marking live here (pure, shared by the
// server and the screens). The server marks quizzes: the browser only ever sees `publicQuiz`.
import { TRAINING_JOBS, type TrainingJob } from './admin-info.js';

export const MAX_LESSONS = 20;
export const MAX_QUESTIONS = 20;
export const MAX_LINKS = 4;
export const MAX_CHOICES = 6;
const ID = /^[a-z0-9-]{1,40}$/;
const GUIDE = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;

export type CourseLevel = 'Beginner' | 'Intermediate';
export const COURSE_LEVELS: readonly CourseLevel[] = ['Beginner', 'Intermediate'];

export interface CourseLink {
	label: string;
	href: string;
}

export interface CourseLesson {
	/** Stays the same when the lesson is renamed or moved, so progress keeps pointing at it. */
	id: string;
	/** The guide holding the lesson text (wiki slug). */
	guide: string;
	minutes: number;
	/** Extra watching, such as a Churchfront lesson. https only. */
	links: CourseLink[];
}

export interface QuizQuestion {
	id: string;
	prompt: string;
	choices: string[];
	/** Index into choices. Never sent to the browser before the quiz is submitted. */
	answer: number;
	/** One line saying why the right answer is right, shown after submitting. */
	why: string;
}

export interface CourseMeta {
	summary: string;
	job: TrainingJob | null;
	/** `worship`: the course is for the worship team ("Band and booth"); absent = by slug and job. */
	team?: 'worship';
	level: CourseLevel;
	order: number;
	lessons: CourseLesson[];
	quiz: { passMark: number; questions: QuizQuestion[] };
}

export type CourseProblem =
	| 'no-summary'
	| 'too-long'
	| 'bad-lesson'
	| 'too-many'
	| 'repeat'
	| 'bad-link'
	| 'bad-question'
	| 'bad-pass-mark';

export const COURSE_PROBLEM_WORDS: Record<CourseProblem, string> = {
	'no-summary': 'Give the course a one-line summary.',
	'too-long': 'Something is too long. Keep titles and choices to a short line.',
	'bad-lesson': 'Every lesson needs a guide picked and the minutes it takes (1 to 120).',
	'too-many': `A course can have up to ${MAX_LESSONS} lessons and ${MAX_QUESTIONS} questions.`,
	repeat: 'Two lessons or questions have the same id. Reload the page and try again.',
	'bad-link': 'Each link needs a few words and an address starting https://.',
	'bad-question': 'Every question needs words, two to six choices and the right answer ticked.',
	'bad-pass-mark': 'The pass mark is a percentage from 50 to 100.'
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

function cleanLinks(raw: unknown): CourseLink[] | null {
	if (raw == null) return [];
	if (!Array.isArray(raw) || raw.length > MAX_LINKS) return null;
	const out: CourseLink[] = [];
	for (const l of raw) {
		const label = str((l as CourseLink)?.label);
		const href = str((l as CourseLink)?.href);
		if (!label || label.length > 120 || !/^https:\/\/\S{1,300}$/.test(href)) return null;
		out.push({ label, href });
	}
	return out;
}

/** Check a course's meta from the editor or storage. Trims text; refuses anything off-shape. */
export function cleanCourseMeta(
	input: unknown
): { ok: true; meta: CourseMeta } | { ok: false; problem: CourseProblem } {
	const r = (input ?? {}) as Record<string, unknown>;
	const summary = str(r.summary);
	if (!summary) return { ok: false, problem: 'no-summary' };
	if (summary.length > 300) return { ok: false, problem: 'too-long' };
	const job = (TRAINING_JOBS as readonly unknown[]).includes(r.job) ? (r.job as TrainingJob) : null;
	const level = COURSE_LEVELS.includes(r.level as CourseLevel)
		? (r.level as CourseLevel)
		: 'Beginner';
	const order = Number.isInteger(r.order) ? Math.max(0, Math.min(999, r.order as number)) : 0;

	const rawLessons = Array.isArray(r.lessons) ? r.lessons : null;
	if (!rawLessons) return { ok: false, problem: 'bad-lesson' };
	if (rawLessons.length > MAX_LESSONS) return { ok: false, problem: 'too-many' };
	const lessons: CourseLesson[] = [];
	const seen = new Set<string>();
	for (const raw of rawLessons) {
		const l = (raw ?? {}) as Record<string, unknown>;
		const id = str(l.id);
		const guide = str(l.guide);
		const minutes = Number(l.minutes);
		// 'quiz' is the quiz's own address (/my/learn/c/<course>/quiz).
		if (!ID.test(id) || id === 'quiz' || !GUIDE.test(guide) || guide.length > 120)
			return { ok: false, problem: 'bad-lesson' };
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120)
			return { ok: false, problem: 'bad-lesson' };
		if (seen.has(id)) return { ok: false, problem: 'repeat' };
		seen.add(id);
		const links = cleanLinks(l.links);
		if (!links) return { ok: false, problem: 'bad-link' };
		lessons.push({ id, guide, minutes, links });
	}

	const q = (r.quiz ?? {}) as Record<string, unknown>;
	const passMark = q.passMark === undefined ? 80 : Number(q.passMark);
	if (!Number.isInteger(passMark) || passMark < 50 || passMark > 100)
		return { ok: false, problem: 'bad-pass-mark' };
	const rawQs = Array.isArray(q.questions) ? q.questions : [];
	if (rawQs.length > MAX_QUESTIONS) return { ok: false, problem: 'too-many' };
	const questions: QuizQuestion[] = [];
	const qSeen = new Set<string>();
	for (const raw of rawQs) {
		const x = (raw ?? {}) as Record<string, unknown>;
		const id = str(x.id);
		const prompt = str(x.prompt);
		const why = str(x.why);
		const choices = Array.isArray(x.choices) ? x.choices.map(str) : [];
		const answer = Number(x.answer);
		if (!ID.test(id) || !prompt || choices.length < 2 || choices.length > MAX_CHOICES)
			return { ok: false, problem: 'bad-question' };
		if (
			choices.some((c) => !c) ||
			!Number.isInteger(answer) ||
			answer < 0 ||
			answer >= choices.length
		)
			return { ok: false, problem: 'bad-question' };
		if (prompt.length > 400 || why.length > 400 || choices.some((c) => c.length > 200))
			return { ok: false, problem: 'too-long' };
		if (qSeen.has(id)) return { ok: false, problem: 'repeat' };
		qSeen.add(id);
		questions.push({ id, prompt, choices, answer, why });
	}
	return {
		ok: true,
		meta: {
			summary,
			job,
			...(r.team === 'worship' ? { team: 'worship' as const } : {}),
			level,
			order,
			lessons,
			quiz: { passMark, questions }
		}
	};
}

/** The lesson guide's slug for a course and lesson id. */
export const lessonSlug = (course: string, lesson: string) => `learn/${course}/${lesson}`;

/** The quiz as the browser may see it before submitting: no answers, no explanations. */
export function publicQuiz(meta: CourseMeta) {
	return {
		passMark: meta.quiz.passMark,
		questions: meta.quiz.questions.map((q) => ({ id: q.id, prompt: q.prompt, choices: q.choices }))
	};
}

export interface MarkedQuestion {
	id: string;
	chosen: number | null;
	answer: number;
	right: boolean;
	why: string;
}

export interface Marked {
	score: number;
	right: number;
	total: number;
	passed: boolean;
	results: MarkedQuestion[];
}

/** Mark answers ({questionId: choice index}) against the quiz. Unanswered counts as wrong. */
export function markQuiz(meta: CourseMeta, answers: Record<string, unknown>): Marked {
	const results = meta.quiz.questions.map((q) => {
		const n = Number(answers[q.id]);
		const chosen = Number.isInteger(n) && n >= 0 && n < q.choices.length ? n : null;
		return { id: q.id, chosen, answer: q.answer, right: chosen === q.answer, why: q.why };
	});
	const right = results.filter((r) => r.right).length;
	const total = results.length;
	const score = total ? Math.round((right / total) * 100) : 0;
	return { score, right, total, passed: total > 0 && score >= meta.quiz.passMark, results };
}

export type CourseState = 'not-started' | 'started' | 'lessons-done' | 'passed';

export interface CourseProgress {
	done: number;
	total: number;
	/** The first lesson not done yet, in course order. */
	nextId: string | null;
	best: number | null;
	passed: boolean;
	passedAt: string | null;
	state: CourseState;
	minutesLeft: number;
}

export interface AttemptMark {
	score: number;
	passed: boolean;
	at: string;
}

/** Where someone is in a course: lessons done, best score, passed. A pass is what counts. */
export function courseProgress(
	meta: Pick<CourseMeta, 'lessons'>,
	doneIds: Iterable<string>,
	attempts: AttemptMark[]
): CourseProgress {
	const ids = new Set(doneIds);
	const done = meta.lessons.filter((l) => ids.has(l.id)).length;
	const next = meta.lessons.find((l) => !ids.has(l.id)) ?? null;
	const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : null;
	const firstPass = attempts.filter((a) => a.passed).sort((a, b) => a.at.localeCompare(b.at))[0];
	const passed = Boolean(firstPass);
	const total = meta.lessons.length;
	const state: CourseState = passed
		? 'passed'
		: total > 0 && done === total
			? 'lessons-done'
			: done > 0 || attempts.length > 0
				? 'started'
				: 'not-started';
	const minutesLeft = meta.lessons.filter((l) => !ids.has(l.id)).reduce((s, l) => s + l.minutes, 0);
	return {
		done,
		total,
		nextId: next?.id ?? null,
		best,
		passed,
		passedAt: firstPass?.at ?? null,
		state,
		minutesLeft
	};
}

export const STATE_WORDS: Record<CourseState, string> = {
	'not-started': 'Not started',
	started: 'In progress',
	'lessons-done': 'Quiz to take',
	passed: 'Passed'
};

/** The teams a course can belong to; /my/learn groups the shelf by them. */
export type CourseTeam = 'tech' | 'creative' | 'worship';
export const COURSE_TEAMS: readonly { id: CourseTeam; label: string }[] = [
	{ id: 'tech', label: 'Sunday tech' },
	{ id: 'creative', label: 'Creative team' },
	{ id: 'worship', label: 'Worship team' }
];
/** Courses with no job that still belong to the Creative team. */
const CREATIVE_COURSES: ReadonlySet<string> = new Set(['church-photo-rules']);

/** Photo and video jobs are the Creative team; so are the few job-less courses named above. */
export function courseTeam(slug: string, job: string | null, team?: 'worship' | null): CourseTeam {
	if (team === 'worship') return 'worship';
	return job === 'photo' || job === 'video' || CREATIVE_COURSES.has(slug) ? 'creative' : 'tech';
}

/** Courses split by team, in team order, leaving out a team with none. */
export function groupByTeam<T extends { team: CourseTeam }>(courses: T[]) {
	return COURSE_TEAMS.map((t) => ({
		...t,
		courses: courses.filter((c) => c.team === t.id)
	})).filter((g) => g.courses.length);
}

/** The lesson number in ?done= (set by the redirect after "Mark done"), or null. */
export function doneParam(url: URL, total: number): number | null {
	const n = Number(url.searchParams.get('done'));
	return Number.isInteger(n) && n >= 1 && n <= total ? n : null;
}
