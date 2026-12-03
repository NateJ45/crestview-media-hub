// "Needs a change" notes and the exam question's lesson: what is kept, what is dropped, and
// that nothing of either reaches a learner. Placeholder content only.
import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import {
	cleanCourseMeta,
	cleanQuestion,
	liveReview,
	publicCheck,
	publicQuestion,
	publicQuiz,
	questionSig,
	withChecked,
	withReview,
	type CourseMeta,
	type QuizQuestion
} from './courses';
import QuestionPreview from './components/content/previews/QuestionPreview.svelte';

vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/'), data: {} } }));

const base = {
	id: 'q1',
	type: 'one',
	prompt: 'Which one?',
	choices: ['Aye', 'Bee'],
	answer: 1,
	why: 'Because Bee.',
	checked: false
};
const noteFor = (q: object) => ({
	note: 'Reword the first choice',
	by: 'Pat',
	at: '2026-12-03T10:00:00.000Z',
	sig: questionSig(q as never)
});
const meta = (over: Record<string, unknown> = {}) => ({
	summary: 'Placeholder.',
	job: null,
	level: 'Beginner',
	order: 1,
	lessons: [
		{
			id: 'one',
			guide: 'learn/x/one',
			minutes: 3,
			links: [],
			check: { questions: [{ ...base, id: 'c1', lesson: 'one' }] }
		}
	],
	quiz: {
		passMark: 85,
		questions: [
			{ ...base, id: 'e1', lesson: 'one' },
			{ ...base, id: 'e2', lesson: 'gone' },
			{ ...base, id: 'e3' }
		]
	},
	...over
});
const clean = (m: unknown): CourseMeta => {
	const r = cleanCourseMeta(m);
	if (!r.ok) throw new Error(r.problem);
	return r.meta;
};

describe('lesson on exam questions', () => {
	it('keeps a real lesson id, drops one that no longer exists, and never keeps it on a check', () => {
		const m = clean(meta());
		expect(m.quiz.questions.map((q) => q.lesson)).toEqual(['one', undefined, undefined]);
		expect(m.lessons[0].check!.questions[0].lesson).toBeUndefined();
	});
	it('reads old questions with no lesson as none', () => {
		const r = cleanQuestion(base);
		expect(r.ok && r.q.lesson).toBeFalsy();
	});
});

describe('reviewer note', () => {
	it('stays while the question is unchanged and unchecked', () => {
		const r = cleanQuestion({ ...base, review: noteFor(base) });
		expect(r.ok && liveReview(r.q)?.note).toBe('Reword the first choice');
	});
	it('is dropped when any word of the question changes (editing clears it)', () => {
		const note = noteFor(base);
		for (const edit of [
			{ prompt: 'Which?' },
			{ why: 'Nope' },
			{ choices: ['Aye', 'Cee'] },
			{ answer: 0 }
		]) {
			const r = cleanQuestion({ ...base, ...edit, review: note });
			expect(r.ok && r.q.review).toBeUndefined();
		}
	});
	it('is dropped when the question is checked, and by withChecked', () => {
		const r = cleanQuestion({ ...base, checked: true, review: noteFor(base) });
		expect(r.ok && r.q.review).toBeUndefined();
		const q = clean(meta());
		const noted = withReview(q, 'e1', noteFor(q.quiz.questions[0]) as never);
		expect(noted.quiz.questions[0].review).toBeDefined();
		expect(noted.quiz.questions[0].checked).toBe(false);
		expect(withChecked(noted, ['e1']).quiz.questions[0].review).toBeUndefined();
		expect(withReview(noted, 'e1', null).quiz.questions[0].review).toBeUndefined();
	});
	it('never reaches a learner: publicQuestion, publicQuiz and publicCheck strip it', () => {
		const m0 = clean(meta());
		const m = withReview(
			withReview(m0, 'e1', noteFor(m0.quiz.questions[0]) as never),
			'c1',
			noteFor(m0.lessons[0].check!.questions[0]) as never
		);
		expect(m.quiz.questions[0].review?.note).toBeTruthy();
		const seen = JSON.stringify([
			publicQuestion(m.quiz.questions[0], 's'),
			publicQuiz(m, undefined, 's'),
			publicCheck(m.lessons[0], 's')
		]);
		expect(seen).not.toContain('Reword the first choice');
		expect(seen).not.toContain('review');
		expect(seen).not.toContain('"lesson"');
		expect(seen).not.toContain('Because Bee');
	});
});

describe('QuestionPreview', () => {
	const q = base as unknown as QuizQuestion;
	it('draws the learner field with no right answer and no why, inert', () => {
		const { body } = render(QuestionPreview, {
			props: { question: q, label: 'Question 1', id: 'qp-test' }
		});
		expect(body).toContain('Which one?');
		expect(body).toContain('Aye');
		expect(body).not.toContain('Because Bee');
		expect(body).not.toContain('Right answer');
		expect(body).toContain('inert');
		expect(body).not.toContain('Shown shuffled');
	});
	it('draws an order question shuffled and says so', () => {
		const order = {
			...base,
			type: 'order',
			choices: ['First', 'Second', 'Third', 'Fourth', 'Fifth']
		} as unknown as QuizQuestion;
		const { body } = render(QuestionPreview, {
			props: { question: order, label: 'Question 2', id: 'qp-order' }
		});
		expect(body).toContain('Shown shuffled to learners.');
		const at = ['First', 'Second', 'Third', 'Fourth', 'Fifth'].map((w) => body.indexOf(w));
		expect(at.every((n) => n > 0)).toBe(true);
		expect(publicQuestion(order, 'preview').choices).not.toEqual(order.choices);
	});
});
