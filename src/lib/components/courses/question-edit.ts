// The course editor's own copy of a question, and the conversions to and from the stored
// shape. Pure, so the "is it dirty?" check compares like with like: a course nobody touched
// opens clean whether its questions are old (no type, no checked) or new.
import {
	MAX_CHOICES,
	QUESTION_TYPES,
	type QuestionReview,
	type QuestionType
} from '#lib/courses.js';

export interface EditQuestion {
	id: string;
	type: QuestionType;
	prompt: string;
	choices: string[];
	/** `one`: the right index; `many`: the right indexes; `order`: absent (the order IS the answer). */
	answer?: number | number[];
	why: string;
	checked: boolean;
	/** Exam questions: the lesson id this one comes from ('' or absent = none). */
	lesson?: string;
	/** A reviewer's "Needs a change" note, carried through a save untouched (the server drops it
	 *  once the question's words change or it is checked). */
	review?: QuestionReview;
}

export const TYPE_OPTIONS: { value: QuestionType; label: string }[] = [
	{ value: 'one', label: 'Pick one' },
	{ value: 'many', label: 'Choose all that apply' },
	{ value: 'order', label: 'Put in order' }
];

const sorted = (xs: number[]) => [...new Set(xs)].sort((a, b) => a - b);

/** One stored or half-filled question as the editor holds it. */
export function toEditQuestion(raw: unknown): EditQuestion {
	const q = (raw ?? {}) as Record<string, unknown>;
	const type = QUESTION_TYPES.includes(q.type as QuestionType) ? (q.type as QuestionType) : 'one';
	const choices = Array.isArray(q.choices) ? q.choices.map((c) => String(c ?? '')) : [];
	const base = {
		id: String(q.id ?? ''),
		type,
		prompt: String(q.prompt ?? ''),
		choices,
		why: String(q.why ?? ''),
		checked: q.checked === true,
		...(typeof q.lesson === 'string' && q.lesson ? { lesson: q.lesson } : {}),
		...(q.review && typeof q.review === 'object' ? { review: q.review as QuestionReview } : {})
	};
	if (type === 'order') return base;
	if (type === 'many') {
		const a = Array.isArray(q.answer) ? sorted(q.answer.map(Number).filter(Number.isInteger)) : [];
		return { ...base, answer: a };
	}
	const n = Number(Array.isArray(q.answer) ? q.answer[0] : q.answer);
	return { ...base, answer: Number.isInteger(n) ? n : 0 };
}

export const toEditQuestions = (raw: unknown): EditQuestion[] =>
	Array.isArray(raw) ? raw.map(toEditQuestion) : [];

/** The editor's question as the server's cleanCourseMeta expects it. */
export function fromEditQuestion(q: EditQuestion) {
	return {
		id: q.id,
		type: q.type,
		prompt: q.prompt,
		choices: q.choices,
		...(q.type === 'order' ? {} : { answer: q.answer }),
		why: q.why,
		checked: q.checked,
		...(q.lesson ? { lesson: q.lesson } : {}),
		...(q.review ? { review: q.review } : {})
	};
}

/** Change a question's type, keeping what can be kept (prompt, choices, a sensible answer). */
export function convertType(q: EditQuestion, to: QuestionType) {
	if (q.type === to) return;
	const first = Array.isArray(q.answer) ? (q.answer[0] ?? 0) : (q.answer ?? 0);
	q.type = to;
	if (to === 'order') delete q.answer;
	else if (to === 'many') q.answer = Array.isArray(q.answer) ? q.answer : [first];
	else q.answer = first;
}

/** Take a choice out and move the answer with it. */
export function removeChoice(q: EditQuestion, c: number) {
	q.choices.splice(c, 1);
	if (q.type === 'one') {
		const a = Number(q.answer ?? 0);
		q.answer = a === c ? 0 : a > c ? a - 1 : a;
	} else if (q.type === 'many') {
		q.answer = sorted(
			((q.answer as number[]) ?? []).filter((n) => n !== c).map((n) => (n > c ? n - 1 : n))
		);
	}
}

export function toggleMany(q: EditQuestion, c: number, on: boolean) {
	const set = new Set((q.answer as number[]) ?? []);
	if (on) set.add(c);
	else set.delete(c);
	q.answer = sorted([...set]);
}

export const canAddChoice = (q: EditQuestion) => q.choices.length < MAX_CHOICES;

export function blankQuestion(id: string): EditQuestion {
	return { id, type: 'one', prompt: '', choices: ['', ''], answer: 0, why: '', checked: false };
}
