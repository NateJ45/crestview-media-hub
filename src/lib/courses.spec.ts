// Courses, the pure parts: cleaning the meta, marking a quiz, progress, and what the browser
// may see before submitting. Placeholder content only.
import { describe, expect, it } from 'vitest';
import {
	cleanCourseMeta,
	courseProgress,
	courseTeam,
	groupByTeam,
	markQuiz,
	publicQuiz,
	type CourseMeta
} from './courses';
import { courseMarks, matrixAfterSignOff, selfTicked, signedOff } from './training-paths';

const meta = (over: Partial<Record<string, unknown>> = {}) => ({
	summary: 'A placeholder course.',
	job: 'sound',
	level: 'Beginner',
	order: 1,
	lessons: [
		{ id: 'one', guide: 'learn/test/one', minutes: 5, links: [] },
		{
			id: 'two',
			guide: 'learn/test/two',
			minutes: 7,
			links: [{ label: 'A video', href: 'https://example.com/v' }]
		}
	],
	quiz: {
		passMark: 80,
		questions: [
			{ id: 'q1', prompt: 'Which?', choices: ['a', 'b'], answer: 1, why: 'Because b.' },
			{ id: 'q2', prompt: 'And?', choices: ['x', 'y', 'z'], answer: 0, why: '' }
		]
	},
	...over
});

const clean = (m: unknown) => {
	const r = cleanCourseMeta(m);
	if (!r.ok) throw new Error(r.problem);
	return r.meta;
};

describe('cleanCourseMeta', () => {
	it('keeps a good course and trims it', () => {
		const m = clean({ ...meta(), summary: '  Spaced  ' });
		expect(m.summary).toBe('Spaced');
		expect(m.lessons.map((l) => l.id)).toEqual(['one', 'two']);
		expect(m.quiz.questions[0].answer).toBe(1);
	});

	it('refuses bad shapes with a named problem', () => {
		const p = (m: unknown) => {
			const r = cleanCourseMeta(m);
			return r.ok ? 'ok' : r.problem;
		};
		expect(p(meta({ summary: '' }))).toBe('no-summary');
		expect(p(meta({ lessons: [{ id: 'quiz', guide: 'x', minutes: 3 }] }))).toBe('bad-lesson');
		expect(p(meta({ lessons: [{ id: 'a', guide: 'x', minutes: 0 }] }))).toBe('bad-lesson');
		expect(
			p(
				meta({
					lessons: [
						{ id: 'a', guide: 'x', minutes: 3 },
						{ id: 'a', guide: 'y', minutes: 3 }
					]
				})
			)
		).toBe('repeat');
		expect(
			p(
				meta({
					lessons: [{ id: 'a', guide: 'x', minutes: 3, links: [{ label: 'L', href: 'http://x' }] }]
				})
			)
		).toBe('bad-link');
		expect(
			p(meta({ quiz: { questions: [{ id: 'q', prompt: 'P', choices: ['a', 'b'], answer: 2 }] } }))
		).toBe('bad-question');
		expect(p(meta({ quiz: { passMark: 30, questions: [] } }))).toBe('bad-pass-mark');
	});

	it('treats an unknown job as none and defaults the level and pass mark', () => {
		const m = clean(meta({ job: 'drums', level: 'Expert', quiz: { questions: [] } }));
		expect(m.job).toBeNull();
		expect(m.level).toBe('Beginner');
		expect(m.quiz.passMark).toBe(80);
	});
});

describe('publicQuiz', () => {
	it('never carries the answers or the reasons', () => {
		const q = publicQuiz(clean(meta()));
		expect(JSON.stringify(q)).not.toMatch(/answer|why|Because/);
		expect(q.questions[1].choices).toEqual(['x', 'y', 'z']);
	});
});

describe('markQuiz', () => {
	const m: CourseMeta = clean(meta());
	it('scores whole percents and passes at the mark', () => {
		expect(markQuiz(m, { q1: 1, q2: 0 })).toMatchObject({ score: 100, right: 2, passed: true });
		expect(markQuiz(m, { q1: 1, q2: 2 })).toMatchObject({ score: 50, right: 1, passed: false });
	});
	it('counts blank or out-of-range answers as wrong', () => {
		const r = markQuiz(m, { q1: 9 });
		expect(r.results.map((x) => x.chosen)).toEqual([null, null]);
		expect(r.score).toBe(0);
	});
	it('never passes an empty quiz', () => {
		expect(markQuiz({ ...m, quiz: { passMark: 80, questions: [] } }, {}).passed).toBe(false);
	});
});

describe('courseProgress', () => {
	const m = clean(meta());
	it('walks from not started to passed', () => {
		expect(courseProgress(m, [], []).state).toBe('not-started');
		const half = courseProgress(m, ['one'], []);
		expect(half).toMatchObject({ state: 'started', done: 1, nextId: 'two', minutesLeft: 7 });
		expect(courseProgress(m, ['one', 'two'], []).state).toBe('lessons-done');
		const tries = [
			{ score: 50, passed: false, at: '2026-11-01T10:00:00Z' },
			{ score: 100, passed: true, at: '2026-11-02T10:00:00Z' }
		];
		expect(courseProgress(m, ['one'], tries)).toMatchObject({
			state: 'passed',
			best: 100,
			passedAt: '2026-11-02T10:00:00Z'
		});
	});
	it('ignores ticks for lessons no longer in the course', () => {
		expect(courseProgress(m, ['gone'], []).done).toBe(0);
	});
});

describe('course steps on a learning path', () => {
	it('tick themselves when the course is passed and never move the Training tab', () => {
		const steps = [
			{ id: 'c', kind: 'course' as const, title: 'Pass it', ref: 'sound-101' },
			{ id: 'g', kind: 'guide' as const, title: 'Read', ref: 'x' }
		];
		expect(courseMarks(steps, new Set(['sound-101'])).map((m) => m.stepId)).toEqual(['c']);
		expect(courseMarks(steps, new Set())).toEqual([]);
		expect(selfTicked('course')).toBe(false);
		expect(signedOff('course')).toBe(false);
		expect(matrixAfterSignOff('', 'course')).toBeNull();
	});
});

describe('course teams', () => {
	it('puts photo and video jobs and the photo rules with the Creative team', () => {
		expect(courseTeam('photo-101', 'photo')).toBe('creative');
		expect(courseTeam('video-101', 'video')).toBe('creative');
		expect(courseTeam('church-photo-rules', null)).toBe('creative');
		expect(courseTeam('sound-101', 'sound')).toBe('tech');
		expect(courseTeam('media-team-101', null)).toBe('tech');
	});
	it('groups in team order and leaves out an empty team', () => {
		const c = (slug: string, team: 'tech' | 'creative') => ({ slug, team });
		const both = groupByTeam([c('a', 'creative'), c('b', 'tech'), c('c', 'tech')]);
		expect(both.map((g) => [g.id, g.courses.length])).toEqual([
			['tech', 2],
			['creative', 1]
		]);
		expect(groupByTeam([c('a', 'tech')]).map((g) => g.id)).toEqual(['tech']);
	});
});
