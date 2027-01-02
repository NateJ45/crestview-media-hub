// Naming a lesson and finding a guide for it: an id that never changes its meaning, and a list
// that narrows to what was typed.
import { describe, expect, it } from 'vitest';
import { courseNeeds, guidesLike, isShelf, lessonIdFrom } from './course-lessons';
import type { CourseLesson, QuizQuestion } from './courses';

const none = new Set<string>();

describe('courseNeeds', () => {
	const lessons = [{ id: 'one', guide: 'sound/one', minutes: 4, links: [] }] as CourseLesson[];
	const quiz = (n: number) => ({
		passMark: 85,
		questions: Array.from({ length: n }, (_, i) => ({ id: `q${i}` }) as QuizQuestion)
	});
	it('names the first thing that is missing', () => {
		expect(courseNeeds({ lessons: [], quiz: quiz(0) }, false)).toBe('It has no lessons yet.');
		expect(courseNeeds({ lessons, quiz: quiz(0) }, false)).toBe('Its exam has no questions yet.');
		expect(courseNeeds({ lessons, quiz: quiz(1) }, false)).toBe('');
	});
	it('never holds back a course that is live for its exam', () => {
		expect(courseNeeds({ lessons, quiz: quiz(0) }, true)).toBe('');
		expect(courseNeeds({ lessons: [], quiz: quiz(1) }, true)).toBe('It has no lessons yet.');
	});
});

describe('isShelf', () => {
	it('is a page that only holds lessons, never a lesson or a guide of the team', () => {
		expect(isShelf({ slug: 'learn', area: 'course' })).toBe(true);
		expect(isShelf({ slug: 'learn/first-sunday', area: 'course' })).toBe(true);
		expect(isShelf({ slug: 'learn/first-sunday/the-booth', area: 'course' })).toBe(false);
		expect(isShelf({ slug: 'sound', area: 'sound' })).toBe(false);
	});
});

describe('lessonIdFrom', () => {
	it('makes a plain id from the words', () => {
		expect(lessonIdFrom('Turn the desk on', none)).toBe('turn-the-desk-on');
		expect(lessonIdFrom('  Câbles & power!  ', none)).toBe('cables-power');
	});
	it('ends a long one on a whole word and stays under 40 letters', () => {
		const id = lessonIdFrom('Turn everything on before the service starts on Sunday', none);
		expect(id).toBe('turn-everything-on-before-the');
		expect(lessonIdFrom('x'.repeat(90), none)).toHaveLength(36);
	});
	it('never uses one that is taken, nor the address of the exam', () => {
		expect(lessonIdFrom('The booth', new Set(['the-booth', 'the-booth-2']))).toBe('the-booth-3');
		expect(lessonIdFrom('Quiz', none)).toBe('quiz-2');
	});
	it('still makes one from words with no letters in them', () => {
		expect(lessonIdFrom('!!!', none)).toBe('lesson');
	});
});

describe('guidesLike', () => {
	const guides = [
		{ title: 'Sound desk basics' },
		{ title: 'How to open the slides' },
		{ title: 'Turn the sound desk on' }
	];
	it('is every guide until something is typed', () => {
		expect(guidesLike(guides, '')).toEqual(guides);
		expect(guidesLike(guides, 'how to')).toEqual(guides);
	});
	it('puts the closest first and leaves out the rest', () => {
		expect(guidesLike(guides, 'Turn on the desk').map((g) => g.title)).toEqual([
			'Turn the sound desk on',
			'Sound desk basics'
		]);
		expect(guidesLike(guides, 'lights')).toEqual([]);
	});
});
