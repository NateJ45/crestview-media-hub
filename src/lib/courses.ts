// Courses: an ordered set of lessons (each lesson's text is a guide, slug learn/<course>/<id>),
// a short check at the end of each lesson, and a final exam drawn from a pool of questions.
// Shape, cleaning, progress and marking live here (pure, shared by the server and the screens).
// The server marks every check and exam: the browser only sees publicQuiz / publicCheck.
import { TRAINING_JOBS, type TrainingJob } from './admin-info.js';

export const MAX_LESSONS = 20;
/** Questions in the final exam's pool (an attempt draws `draw` of them). */
export const MAX_QUESTIONS = 60;
/** Questions in one lesson check. */
export const MAX_CHECK = 6;
export const MAX_LINKS = 4;
export const MAX_CHOICES = 8;
/** The pass mark a course gets when its details give none. Older courses keep theirs. */
export const DEFAULT_PASS_MARK = 85;
const ID = /^[a-z0-9-]{1,40}$/;
const GUIDE = /^[a-z0-9-]+(\/[a-z0-9-]+)*$/;

export type CourseLevel = 'Beginner' | 'Intermediate' | 'Advanced';
export const COURSE_LEVELS: readonly CourseLevel[] = ['Beginner', 'Intermediate', 'Advanced'];

export interface CourseLink {
	label: string;
	href: string;
}

/**
 * `one`: pick one (answer is its index). `many`: choose all that apply (answer is the set of
 * right indexes; right only when exactly that set is picked). `order`: put in order (choices
 * are written in the right order and there is no answer; the browser gets them shuffled).
 */
export type QuestionType = 'one' | 'many' | 'order';
export const QUESTION_TYPES: readonly QuestionType[] = ['one', 'many', 'order'];

export interface QuizQuestion {
	id: string;
	type: QuestionType;
	prompt: string;
	choices: string[];
	/** `one`: an index; `many`: sorted indexes; `order`: absent. Never sent before submitting. */
	answer?: number | number[];
	/** One line saying why the right answer is right, shown after submitting. */
	why: string;
	/** A person has checked the question and its answer. Unchecked questions still count. */
	checked: boolean;
	/** Exam questions only: the lesson (its permanent id) this question comes from. Optional. */
	lesson?: string;
	/**
	 * A reviewer asked for a change (decision 2026-12-03). Seen only by the course's editors in
	 * the course editor: never sent to a learner, never indexed. `sig` is the question's words
	 * when the note was written; the note is dropped as soon as they change or it is checked.
	 */
	review?: QuestionReview;
}

export interface QuestionReview {
	note: string;
	/** First name only. */
	by: string;
	at: string;
	sig: string;
}

export const MAX_REVIEW_NOTE = 300;

/** A short fingerprint of what a reviewer read: type, words, choices, answer and why. */
export function questionSig(
	q: Pick<QuizQuestion, 'type' | 'prompt' | 'choices' | 'answer' | 'why'>
): string {
	const text = JSON.stringify([
		q.type,
		q.prompt,
		q.choices,
		q.type === 'order' ? null : q.answer,
		q.why
	]);
	let h = 5381;
	for (let i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0;
	return h.toString(36);
}

/** The reviewer's note, only while it still describes this question. */
export const liveReview = (q: QuizQuestion): QuestionReview | null =>
	!q.checked && q.review && q.review.sig === questionSig(q) ? q.review : null;

function cleanReview(x: unknown): QuestionReview | undefined {
	const r = (x ?? {}) as Record<string, unknown>;
	const note = str(r.note);
	const by = str(r.by);
	const at = str(r.at);
	const sig = str(r.sig);
	if (!note || note.length > MAX_REVIEW_NOTE || !sig || !by || by.length > 60 || !at)
		return undefined;
	return { note, by, at, sig };
}

export interface CourseLesson {
	/** Stays the same when the lesson is renamed or moved, so progress keeps pointing at it. */
	id: string;
	/** The guide holding the lesson text (wiki slug). */
	guide: string;
	minutes: number;
	/** Extra watching, such as a Churchfront lesson. https only. */
	links: CourseLink[];
	/** A short check at the end of the lesson; passing it ticks the lesson. */
	check?: { questions: QuizQuestion[] };
}

export interface CourseQuiz {
	passMark: number;
	/** Questions per attempt, drawn at random from the pool; absent = all of them. */
	draw?: number;
	/** The pool. */
	questions: QuizQuestion[];
}

export interface CourseMeta {
	summary: string;
	job: TrainingJob | null;
	/** `worship`: the course is for the worship team ("Band and booth"); absent = by slug and job. */
	team?: 'worship';
	level: CourseLevel;
	order: number;
	lessons: CourseLesson[];
	quiz: CourseQuiz;
}

export type CourseProblem =
	| 'no-summary'
	| 'too-long'
	| 'bad-lesson'
	| 'too-many'
	| 'repeat'
	| 'bad-link'
	| 'bad-question'
	| 'bad-check'
	| 'bad-draw'
	| 'bad-pass-mark';

export const COURSE_PROBLEM_WORDS: Record<CourseProblem, string> = {
	'no-summary': 'Give the course a one-line summary.',
	'too-long': 'Something is too long. Keep titles and choices to a short line.',
	'bad-lesson': 'Every lesson needs a guide picked and the minutes it takes (1 to 120).',
	'too-many': `A course can have up to ${MAX_LESSONS} lessons and ${MAX_QUESTIONS} exam questions.`,
	repeat: 'Two lessons or questions have the same id. Reload the page and try again.',
	'bad-link': 'Each link needs a few words and an address starting https://.',
	'bad-question': `Every question needs words and two to ${MAX_CHOICES} choices. Pick one: tick the right one. Choose all: tick at least one. Put in order: write them in the right order, no two the same.`,
	'bad-check': `A lesson check has one to ${MAX_CHECK} questions.`,
	'bad-draw': 'Questions per try must be a whole number from 1 to the number of questions.',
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

/** One question, cleaned. Old questions (no type, no checked) read as `one`, not checked. */
export function cleanQuestion(
	raw: unknown
): { ok: true; q: QuizQuestion } | { ok: false; problem: CourseProblem } {
	const x = (raw ?? {}) as Record<string, unknown>;
	const id = str(x.id);
	const prompt = str(x.prompt);
	const why = str(x.why);
	const type: QuestionType =
		x.type === undefined || x.type === null || x.type === ''
			? 'one'
			: QUESTION_TYPES.includes(x.type as QuestionType)
				? (x.type as QuestionType)
				: ('bad' as QuestionType);
	if (!QUESTION_TYPES.includes(type)) return { ok: false, problem: 'bad-question' };
	const choices = Array.isArray(x.choices) ? x.choices.map(str) : [];
	if (!ID.test(id) || !prompt || choices.length < 2 || choices.length > MAX_CHOICES)
		return { ok: false, problem: 'bad-question' };
	if (choices.some((c) => !c)) return { ok: false, problem: 'bad-question' };
	if (prompt.length > 400 || why.length > 400 || choices.some((c) => c.length > 200))
		return { ok: false, problem: 'too-long' };
	const checked = x.checked === true;
	const lesson = ID.test(str(x.lesson)) ? str(x.lesson) : undefined;
	const review = cleanReview(x.review);
	const extras = (q: QuizQuestion): QuizQuestion => {
		if (lesson) q.lesson = lesson;
		// A note stays only on an unchecked question whose words are still the ones it was about.
		if (review && !checked && review.sig === questionSig(q)) q.review = review;
		return q;
	};
	const inRange = (n: unknown) =>
		Number.isInteger(n) && (n as number) >= 0 && (n as number) < choices.length;
	if (type === 'one') {
		const answer = Number(x.answer);
		if (!inRange(answer)) return { ok: false, problem: 'bad-question' };
		return { ok: true, q: extras({ id, type, prompt, choices, answer, why, checked }) };
	}
	if (type === 'many') {
		if (!Array.isArray(x.answer) || !x.answer.length) return { ok: false, problem: 'bad-question' };
		const set = [...new Set(x.answer.map(Number))];
		if (set.length !== x.answer.length || !set.every(inRange))
			return { ok: false, problem: 'bad-question' };
		return {
			ok: true,
			q: extras({ id, type, prompt, choices, answer: set.sort((a, b) => a - b), why, checked })
		};
	}
	// order: the choices are the right order. Two the same could never be told apart.
	if (new Set(choices).size !== choices.length) return { ok: false, problem: 'bad-question' };
	return { ok: true, q: extras({ id, type, prompt, choices, why, checked }) };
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

	// Question ids are unique across the whole course (exam pool and every lesson check), so
	// a review tick or a stored draw always points at exactly one question.
	const qSeen = new Set<string>();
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
		const lesson: CourseLesson = { id, guide, minutes, links };
		if (l.check != null) {
			const cq = (l.check as Record<string, unknown>)?.questions;
			// An empty check is the same as none (the editor may leave one behind).
			if (!Array.isArray(cq) || cq.length > MAX_CHECK) return { ok: false, problem: 'bad-check' };
			const questions: QuizQuestion[] = [];
			for (const q of cq) {
				const c = cleanQuestion(q);
				if (!c.ok) return c;
				if (qSeen.has(c.q.id)) return { ok: false, problem: 'repeat' };
				qSeen.add(c.q.id);
				// "Lesson this comes from" is for exam questions; a lesson's own check has none.
				delete c.q.lesson;
				questions.push(c.q);
			}
			if (questions.length) lesson.check = { questions };
		}
		lessons.push(lesson);
	}

	const q = (r.quiz ?? {}) as Record<string, unknown>;
	const passMark = q.passMark === undefined ? DEFAULT_PASS_MARK : Number(q.passMark);
	if (!Number.isInteger(passMark) || passMark < 50 || passMark > 100)
		return { ok: false, problem: 'bad-pass-mark' };
	const rawQs = Array.isArray(q.questions) ? q.questions : [];
	if (rawQs.length > MAX_QUESTIONS) return { ok: false, problem: 'too-many' };
	const questions: QuizQuestion[] = [];
	for (const raw of rawQs) {
		const c = cleanQuestion(raw);
		if (!c.ok) return c;
		if (qSeen.has(c.q.id)) return { ok: false, problem: 'repeat' };
		qSeen.add(c.q.id);
		// A lesson that is gone is dropped quietly (ids are permanent, so this only follows a removal).
		if (c.q.lesson && !seen.has(c.q.lesson)) delete c.q.lesson;
		questions.push(c.q);
	}
	const quiz: CourseQuiz = { passMark, questions };
	if (q.draw !== undefined && q.draw !== null && q.draw !== '') {
		const draw = Number(q.draw);
		if (!Number.isInteger(draw) || draw < 1 || draw > Math.max(1, questions.length))
			return { ok: false, problem: 'bad-draw' };
		// Drawing every question is the same as no draw.
		if (draw < questions.length) quiz.draw = draw;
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
			quiz
		}
	};
}

/** The lesson guide's slug for a course and lesson id. */
export const lessonSlug = (course: string, lesson: string) => `learn/${course}/${lesson}`;

// ---- What the browser may see ---------------------------------------------------------

/** A small seeded random generator (mulberry32 over a string hash): same seed, same order. */
export function seeded(seed: string): () => number {
	let h = 1779033703 ^ seed.length;
	for (let i = 0; i < seed.length; i++) {
		h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
		h = (h << 13) | (h >>> 19);
	}
	let a = h >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** The items shuffled (Fisher-Yates) with the given random source. Never changes the input. */
export function shuffle<T>(items: readonly T[], rand: () => number = Math.random): T[] {
	const out = [...items];
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		[out[i], out[j]] = [out[j], out[i]];
	}
	return out;
}

/** An order question's choices as the browser gets them: shuffled, never already in order. */
export function orderShuffle(choices: readonly string[], seed: string): string[] {
	const out = shuffle(choices, seeded(seed));
	if (out.length > 1 && out.every((c, i) => c === choices[i])) out.push(out.shift()!);
	return out;
}

export interface PublicQuestion {
	id: string;
	type: QuestionType;
	prompt: string;
	choices: string[];
}

/** A question without its answer or why. Order questions come shuffled (stable per seed). */
export function publicQuestion(q: QuizQuestion, seed: string): PublicQuestion {
	return {
		id: q.id,
		type: q.type,
		prompt: q.prompt,
		choices: q.type === 'order' ? orderShuffle(q.choices, `${seed}:${q.id}`) : [...q.choices]
	};
}

/**
 * The exam as the browser may see it before submitting: the drawn questions only, no answers,
 * no explanations. `ids` is the attempt's draw (see drawQuestions); `seed` its id.
 */
export function publicQuiz(meta: CourseMeta, ids?: readonly string[], seed = '') {
	const byId = new Map(meta.quiz.questions.map((q) => [q.id, q]));
	const picked = ids
		? ids.map((id) => byId.get(id)).filter((q): q is QuizQuestion => !!q)
		: meta.quiz.questions;
	return {
		passMark: meta.quiz.passMark,
		pool: meta.quiz.questions.length,
		questions: picked.map((q) => publicQuestion(q, seed))
	};
}

/** A lesson's check as the browser may see it, or null when the lesson has none. */
export function publicCheck(lesson: CourseLesson, seed: string) {
	return lesson.check?.questions.length
		? { questions: lesson.check.questions.map((q) => publicQuestion(q, seed)) }
		: null;
}

/**
 * The questions for one exam attempt: `draw` of the pool at random, or all of them in pool
 * order when the course draws them all.
 */
export function drawQuestions(meta: CourseMeta, rand: () => number = Math.random): string[] {
	const ids = meta.quiz.questions.map((q) => q.id);
	const n = meta.quiz.draw;
	return n && n < ids.length ? shuffle(ids, rand).slice(0, n) : ids;
}

/** A stored draw still fits the course: same size, and every question is still in the pool. */
export function drawFits(meta: CourseMeta, ids: readonly string[]): boolean {
	const pool = new Set(meta.quiz.questions.map((q) => q.id));
	const want = meta.quiz.draw ?? pool.size;
	return (
		ids.length === want &&
		ids.length > 0 &&
		new Set(ids).size === ids.length &&
		ids.every((id) => pool.has(id))
	);
}

// ---- Marking --------------------------------------------------------------------------

/** What was given for a question: an index (one), indexes (many) or choice words (order). */
export type Given = number | number[] | string[];

export interface MarkedQuestion {
	id: string;
	type: QuestionType;
	/** What the person gave, or null for blank. */
	chosen: Given | null;
	/** The right answer: an index, sorted indexes, or the choices in the right order. */
	answer: Given;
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

const asList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);

/** Mark one question. Partly right (a missing or extra pick, one step out of place) is wrong. */
export function markQuestion(q: QuizQuestion, given: unknown): MarkedQuestion {
	const base = { id: q.id, type: q.type, why: q.why };
	if (q.type === 'one') {
		const first = asList(given)[0];
		const n = first === '' || first == null ? NaN : Number(first);
		const chosen = Number.isInteger(n) && n >= 0 && n < q.choices.length ? n : null;
		return { ...base, chosen, answer: q.answer as number, right: chosen === q.answer };
	}
	if (q.type === 'many') {
		const picks = [
			...new Set(
				asList(given)
					.filter((v) => v !== '' && v != null)
					.map(Number)
					.filter((n) => Number.isInteger(n) && n >= 0 && n < q.choices.length)
			)
		].sort((a, b) => a - b);
		const answer = q.answer as number[];
		const right = picks.length === answer.length && picks.every((n, i) => n === answer[i]);
		return { ...base, chosen: picks.length ? picks : null, answer, right };
	}
	// order: the words in the order given, each choice exactly once.
	const words = asList(given).map((v) => (typeof v === 'string' ? v.trim() : ''));
	const valid =
		words.length === q.choices.length &&
		new Set(words).size === words.length &&
		words.every((w) => q.choices.includes(w));
	const chosen = valid ? words : null;
	const right = valid && words.every((w, i) => w === q.choices[i]);
	return { ...base, chosen, answer: [...q.choices], right };
}

function tally(results: MarkedQuestion[], passMark: number): Marked {
	const right = results.filter((r) => r.right).length;
	const total = results.length;
	const score = total ? Math.round((right / total) * 100) : 0;
	return { score, right, total, passed: total > 0 && score >= passMark, results };
}

/**
 * Mark answers ({questionId: given}) against the exam. `ids` is the attempt's draw: only those
 * questions are marked, in that order. Unanswered counts as wrong.
 */
export function markQuiz(
	meta: CourseMeta,
	answers: Record<string, unknown>,
	ids?: readonly string[]
): Marked {
	const byId = new Map(meta.quiz.questions.map((q) => [q.id, q]));
	const qs = ids
		? ids.map((id) => byId.get(id)).filter((q): q is QuizQuestion => !!q)
		: meta.quiz.questions;
	return tally(
		qs.map((q) => markQuestion(q, answers[q.id])),
		meta.quiz.passMark
	);
}

/** Mark a lesson check. It passes only when every question is right (go again at once). */
export function markCheck(lesson: CourseLesson, answers: Record<string, unknown>): Marked {
	const qs = lesson.check?.questions ?? [];
	return tally(
		qs.map((q) => markQuestion(q, answers[q.id])),
		100
	);
}

/**
 * After an exam try that did not pass: the lessons behind the missed questions (those that name
 * one, `QuizQuestion.lesson`), in lesson order, each once with how many misses came from it,
 * three at most. Only ever called on a marked result, so nothing here is known before submit.
 */
export function lessonsToRead(
	meta: CourseMeta,
	marked: Pick<Marked, 'results'>,
	max = 3
): { lesson: string; count: number }[] {
	const from = new Map(meta.quiz.questions.map((q) => [q.id, q.lesson]));
	const counts = new Map<string, number>();
	for (const r of marked.results) {
		const lesson = r.right ? undefined : from.get(r.id);
		if (lesson) counts.set(lesson, (counts.get(lesson) ?? 0) + 1);
	}
	return meta.lessons
		.filter((l) => counts.has(l.id))
		.slice(0, max)
		.map((l) => ({ lesson: l.id, count: counts.get(l.id)! }));
}

/** Answers from a form: every `q:<id>` field, repeated fields kept as a list. */
export function answersFrom(form: FormData): Record<string, unknown> {
	const out: Record<string, unknown> = {};
	for (const k of new Set([...form.keys()]))
		if (k.startsWith('q:')) {
			const all = form.getAll(k).map(String);
			out[k.slice(2)] = all.length === 1 ? all[0] : all;
		}
	return out;
}

// ---- Being checked --------------------------------------------------------------------

export interface QuestionPlace {
	/** 'quiz' for the final exam, else the lesson id. */
	where: string;
	question: QuizQuestion;
}

/** Every question in the course with where it lives: lesson checks in lesson order, then the exam. */
export function allQuestions(meta: CourseMeta): QuestionPlace[] {
	return [
		...meta.lessons.flatMap((l) =>
			(l.check?.questions ?? []).map((question) => ({ where: l.id, question }))
		),
		...meta.quiz.questions.map((question) => ({ where: 'quiz', question }))
	];
}

/** The meta with one question's reviewer note set (or cleared with null). It stays unchecked. */
export function withReview(
	meta: CourseMeta,
	id: string,
	review: QuestionReview | null
): CourseMeta {
	const set = (q: QuizQuestion) => {
		if (q.id !== id) return q;
		const { review: _old, ...rest } = q;
		return review ? { ...rest, review } : rest;
	};
	return {
		...meta,
		lessons: meta.lessons.map((l) =>
			l.check ? { ...l, check: { questions: l.check.questions.map(set) } } : l
		),
		quiz: { ...meta.quiz, questions: meta.quiz.questions.map(set) }
	};
}

/** Questions no person has checked yet. */
export const uncheckedQuestions = (meta: CourseMeta) =>
	allQuestions(meta).filter((p) => !p.question.checked);

/** The course shows "Some questions are being checked" while any question is unchecked. */
export const beingChecked = (meta: CourseMeta) => uncheckedQuestions(meta).length > 0;

/** The meta with the given questions marked checked (a new object; the input is untouched). */
export function withChecked(meta: CourseMeta, ids: Iterable<string>): CourseMeta {
	const tick = new Set(ids);
	const mark = (q: QuizQuestion) => {
		if (!tick.has(q.id)) return q;
		const { review: _gone, ...rest } = q;
		return { ...rest, checked: true };
	};
	return {
		...meta,
		lessons: meta.lessons.map((l) =>
			l.check ? { ...l, check: { questions: l.check.questions.map(mark) } } : l
		),
		quiz: { ...meta.quiz, questions: meta.quiz.questions.map(mark) }
	};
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
	'lessons-done': 'Exam to take',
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
/** Every social course (slugs `social-*` and `youth-social-*`) sits with the Creative team too. */
const SOCIAL_COURSE = /^(?:youth-)?social-/;

/** Photo and video jobs are the Creative team; so are the few job-less courses named above. */
export function courseTeam(slug: string, job: string | null, team?: 'worship' | null): CourseTeam {
	if (team === 'worship') return 'worship';
	return job === 'photo' ||
		job === 'video' ||
		CREATIVE_COURSES.has(slug) ||
		SOCIAL_COURSE.test(slug)
		? 'creative'
		: 'tech';
}

/**
 * The courses an Academy job row lists: the job's own, and for Photo and Video also the
 * job-less Creative courses (photo rules and every social course), so the Creative team finds
 * them where it already looks.
 */
export function coursesForJob<T extends { slug: string; job: string | null; team: CourseTeam }>(
	courses: readonly T[],
	job: string
): T[] {
	const creativeJob = job === 'photo' || job === 'video';
	return courses.filter(
		(c) => c.job === job || (creativeJob && c.job === null && c.team === 'creative')
	);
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
