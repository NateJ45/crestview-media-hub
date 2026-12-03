// Courses, the pure parts: cleaning the meta, marking a quiz, progress, and what the browser
// may see before submitting. Placeholder content only.
import { describe, expect, it } from 'vitest';
import {
	cleanCourseMeta,
	courseProgress,
	courseTeam,
	coursesForJob,
	groupByTeam,
	beingChecked,
	drawFits,
	drawQuestions,
	lessonsToRead,
	markCheck,
	markQuestion,
	markQuiz,
	orderShuffle,
	publicCheck,
	publicQuiz,
	seeded,
	uncheckedQuestions,
	withChecked,
	type CourseMeta,
	type QuizQuestion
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

/** Everything the browser may hold of a question before it is marked. */
const SHOWN = ['choices', 'id', 'prompt', 'type'];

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
		expect(m.quiz.passMark).toBe(85);
	});
});

describe('publicQuiz', () => {
	it('never carries the answers or the reasons', () => {
		const q = publicQuiz(clean(meta()));
		expect(JSON.stringify(q)).not.toMatch(/answer|why|Because/);
		expect(q.questions[1].choices).toEqual(['x', 'y', 'z']);
	});
});

describe('exam questions that name a lesson (wave 2.4)', () => {
	const withLessons = () =>
		clean(
			meta({
				lessons: [
					{
						id: 'one',
						guide: 'learn/test/one',
						minutes: 5,
						links: [],
						check: {
							questions: [
								{ id: 'c1', prompt: 'Check?', choices: ['a', 'b'], answer: 0, lesson: 'two' }
							]
						}
					},
					{ id: 'two', guide: 'learn/test/two', minutes: 7, links: [] }
				],
				quiz: {
					passMark: 80,
					questions: [
						{ id: 'q1', prompt: 'Which?', choices: ['a', 'b'], answer: 1, lesson: 'two' },
						{ id: 'q2', prompt: 'And?', choices: ['x', 'y'], answer: 0, lesson: 'one' },
						{ id: 'q3', prompt: 'More?', choices: ['x', 'y'], answer: 0, lesson: 'two' },
						{ id: 'q4', prompt: 'Gone?', choices: ['x', 'y'], answer: 0, lesson: 'removed' },
						{ id: 'q5', prompt: 'Odd?', choices: ['x', 'y'], answer: 0, lesson: 'not an id!' },
						{ id: 'q6', prompt: 'Plain?', choices: ['x', 'y'], answer: 0 }
					]
				}
			})
		);

	it('keeps a lesson id of this course and drops any other', () => {
		const m = withLessons();
		expect(m.quiz.questions.map((q) => q.lesson)).toEqual([
			'two',
			'one',
			'two',
			undefined,
			undefined,
			undefined
		]);
		// A check question already sits in its lesson.
		expect(m.lessons[0].check?.questions[0].lesson).toBeUndefined();
	});

	it('never sends the lesson with a question before it is marked', () => {
		const q = publicQuiz(withLessons(), undefined, 'seed');
		expect(JSON.stringify(q)).not.toMatch(/lesson/);
		for (const x of q.questions) expect(Object.keys(x).sort()).toEqual(SHOWN);
	});

	it('lists the lessons behind the misses, in lesson order, each once', () => {
		const m = withLessons();
		const marked = markQuiz(m, { q1: 0, q2: 1, q3: 1, q4: 1, q6: 1 });
		expect(lessonsToRead(m, marked)).toEqual([
			{ lesson: 'one', count: 1 },
			{ lesson: 'two', count: 2 }
		]);
		expect(lessonsToRead(m, marked, 1)).toEqual([{ lesson: 'one', count: 1 }]);
		// Nothing to point at when every miss names no lesson, or nothing was missed.
		expect(lessonsToRead(m, markQuiz(m, { q1: 1, q2: 0, q3: 0, q4: 0, q5: 0 }))).toEqual([]);
		// Marking itself is unchanged: a marked question carries no lesson.
		expect(JSON.stringify(marked)).not.toMatch(/lesson/);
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
		for (const slug of [
			'social-101',
			'social-201',
			'social-301',
			'social-consent',
			'youth-social-101',
			'youth-social-approver'
		])
			expect(courseTeam(slug, null), slug).toBe('creative');
		expect(courseTeam('socialite-101', null)).toBe('tech');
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

describe('question types', () => {
	const q = (over: Record<string, unknown>): QuizQuestion => {
		const m = clean(
			meta({ quiz: { passMark: 85, questions: [{ id: 'x', prompt: 'P', why: 'W', ...over }] } })
		);
		return m.quiz.questions[0];
	};
	const one = q({ choices: ['a', 'b', 'c'], answer: 2 });
	const many = q({ type: 'many', choices: ['a', 'b', 'c', 'd'], answer: [3, 0] });
	const order = q({ type: 'order', choices: ['first', 'second', 'third'] });

	it('reads an old question as pick one, not yet checked', () => {
		expect(one).toMatchObject({ type: 'one', answer: 2, checked: false });
		expect(q({ choices: ['a', 'b'], answer: 0, checked: true }).checked).toBe(true);
	});

	it('marks pick one', () => {
		expect(markQuestion(one, 2).right).toBe(true);
		expect(markQuestion(one, '2').right).toBe(true);
		expect(markQuestion(one, 1)).toMatchObject({ right: false, chosen: 1 });
		expect(markQuestion(one, '')).toMatchObject({ right: false, chosen: null });
	});

	it('marks choose all that apply only when exactly the right set is picked', () => {
		expect(many.answer).toEqual([0, 3]);
		expect(markQuestion(many, ['3', '0']).right).toBe(true);
		expect(markQuestion(many, [0]).right).toBe(false); // one missing
		expect(markQuestion(many, [0, 3, 1]).right).toBe(false); // one extra
		expect(markQuestion(many, [0, 1, 2, 3]).right).toBe(false); // everything ticked
		expect(markQuestion(many, undefined)).toMatchObject({ right: false, chosen: null });
		expect(markQuestion(many, [0, 0, 3]).right).toBe(true); // a repeat is one pick
	});

	it('marks put in order by the words, and a near miss is wrong', () => {
		expect(order.answer).toBeUndefined();
		expect(markQuestion(order, ['first', 'second', 'third']).right).toBe(true);
		expect(markQuestion(order, ['second', 'first', 'third']).right).toBe(false);
		expect(markQuestion(order, ['first', 'second'])).toMatchObject({ right: false, chosen: null });
		expect(markQuestion(order, ['first', 'first', 'third']).chosen).toBeNull();
		expect(markQuestion(order, 'first').right).toBe(false);
		expect(markQuestion(order, []).answer).toEqual(['first', 'second', 'third']);
	});

	it('refuses broken new questions', () => {
		const p = (over: Record<string, unknown>) => {
			const r = cleanCourseMeta(meta({ quiz: { questions: [{ id: 'x', prompt: 'P', ...over }] } }));
			return r.ok ? 'ok' : r.problem;
		};
		expect(p({ type: 'many', choices: ['a', 'b'], answer: [] })).toBe('bad-question');
		expect(p({ type: 'many', choices: ['a', 'b'], answer: [0, 5] })).toBe('bad-question');
		expect(p({ type: 'many', choices: ['a', 'b'], answer: 1 })).toBe('bad-question');
		expect(p({ type: 'order', choices: ['a', 'a'] })).toBe('bad-question');
		expect(p({ type: 'pick', choices: ['a', 'b'], answer: 0 })).toBe('bad-question');
		expect(p({ type: 'order', choices: ['a', 'b'] })).toBe('ok');
	});
});

describe('lesson checks, the pool and being checked', () => {
	const pool = Array.from({ length: 6 }, (_, i) => ({
		id: `p${i}`,
		prompt: `Pool ${i}`,
		choices: ['a', 'b'],
		answer: 0,
		why: 'Because a.'
	}));
	const withCheck = () =>
		clean(
			meta({
				level: 'Advanced',
				lessons: [
					{
						id: 'one',
						guide: 'learn/test/one',
						minutes: 5,
						check: {
							questions: [
								{
									id: 'c1',
									prompt: 'C1',
									choices: ['a', 'b'],
									answer: 1,
									why: 'B.',
									checked: true
								},
								{ id: 'c2', type: 'order', prompt: 'C2', choices: ['x', 'y', 'z'], why: 'XYZ.' }
							]
						}
					}
				],
				quiz: { passMark: 85, draw: 4, questions: pool }
			})
		);

	it('keeps the level, the check and the draw', () => {
		const m = withCheck();
		expect(m.level).toBe('Advanced');
		expect(m.lessons[0].check?.questions.map((x) => x.id)).toEqual(['c1', 'c2']);
		expect(m.quiz.draw).toBe(4);
		// Drawing every question is the same as no draw; a draw bigger than the pool is refused.
		expect(
			clean(meta({ quiz: { draw: 2, questions: pool.slice(0, 2) } })).quiz.draw
		).toBeUndefined();
		const r = cleanCourseMeta(meta({ quiz: { draw: 7, questions: pool } }));
		expect(r.ok ? 'ok' : r.problem).toBe('bad-draw');
	});

	it('refuses a question id used twice anywhere in the course, and a check over six', () => {
		const m = withCheck();
		const r = cleanCourseMeta({
			...m,
			quiz: { ...m.quiz, questions: [...pool, { ...pool[0], id: 'c1' }] }
		});
		expect(r.ok ? 'ok' : r.problem).toBe('repeat');
		const seven = [...pool, { ...pool[0], id: 'p9' }];
		const big = cleanCourseMeta(
			meta({ lessons: [{ id: 'a', guide: 'x', minutes: 3, check: { questions: seven } }] })
		);
		expect(big.ok ? 'ok' : big.problem).toBe('bad-check');
	});

	it('draws the set size at random from the pool, and checks a stored draw', () => {
		const m = withCheck();
		const ids = drawQuestions(m, seeded('one'));
		expect(ids).toHaveLength(4);
		expect(new Set(ids).size).toBe(4);
		expect(drawFits(m, ids)).toBe(true);
		expect(drawFits(m, ids.slice(0, 3))).toBe(false);
		expect(drawFits(m, [...ids.slice(0, 3), 'gone'])).toBe(false);
		expect(drawQuestions(clean(meta()))).toEqual(['q1', 'q2']);
		const seen = new Set(
			Array.from({ length: 20 }, (_, i) => drawQuestions(m, seeded(String(i))).join())
		);
		expect(seen.size).toBeGreaterThan(1);
	});

	it('marks only the drawn questions', () => {
		const m = withCheck();
		const r = markQuiz(m, { p0: 0, p1: 0, p2: 1 }, ['p2', 'p0']);
		expect(r.results.map((x) => x.id)).toEqual(['p2', 'p0']);
		expect(r).toMatchObject({ total: 2, right: 1, score: 50, passed: false });
	});

	it('never sends answers or reasons, and shuffles order questions out of order', () => {
		const m = withCheck();
		const q = publicQuiz(m, ['p1', 'p3'], 'seed');
		expect(q.questions.map((x) => x.id)).toEqual(['p1', 'p3']);
		expect(q.pool).toBe(6);
		expect(JSON.stringify(q)).not.toMatch(/answer|why|Because|checked/);
		const c = publicCheck(m.lessons[0], 'seed')!;
		expect(JSON.stringify(c)).not.toMatch(/answer|why|checked|XYZ|B\./);
		expect(c.questions[1].choices).not.toEqual(['x', 'y', 'z']);
		expect([...c.questions[1].choices].sort()).toEqual(['x', 'y', 'z']);
		expect(publicCheck(m.lessons[0], 'seed')).toEqual(c); // stable per seed
		for (let i = 0; i < 30; i++) expect(orderShuffle(['a', 'b'], String(i))).toEqual(['b', 'a']);
		expect(publicCheck(clean(meta()).lessons[0], 's')).toBeNull();
	});

	it('passes a lesson check only when every answer is right', () => {
		const l = withCheck().lessons[0];
		expect(markCheck(l, { c1: 1, c2: ['x', 'y', 'z'] }).passed).toBe(true);
		expect(markCheck(l, { c1: 1, c2: ['y', 'x', 'z'] })).toMatchObject({
			passed: false,
			right: 1
		});
	});

	it('lists unchecked questions and ticks them', () => {
		const m = withCheck();
		expect(beingChecked(m)).toBe(true);
		expect(uncheckedQuestions(m).map((p) => `${p.where}:${p.question.id}`)).toEqual([
			'one:c2',
			...pool.map((x) => `quiz:${x.id}`)
		]);
		const all = withChecked(m, ['c2', ...pool.map((x) => x.id)]);
		expect(beingChecked(all)).toBe(false);
		expect(beingChecked(m)).toBe(true); // the input is left alone
	});
});

describe('courses on an Academy job row', () => {
	const c = (slug: string, job: string | null) => ({ slug, job, team: courseTeam(slug, job) });
	const all = [
		c('photo-101', 'photo'),
		c('video-101', 'video'),
		c('sound-101', 'sound'),
		c('church-photo-rules', null),
		c('social-101', null),
		c('youth-social-approver', null),
		c('welcome-tour', null)
	];
	const slugs = (job: string) => coursesForJob(all, job).map((x) => x.slug);
	it('gives Photo and Video the job-less Creative courses as well as their own', () => {
		expect(slugs('photo')).toEqual([
			'photo-101',
			'church-photo-rules',
			'social-101',
			'youth-social-approver'
		]);
		expect(slugs('video')).toContain('social-101');
		expect(slugs('video')).not.toContain('photo-101');
	});
	it('keeps other jobs to their own courses', () => {
		expect(slugs('sound')).toEqual(['sound-101']);
	});
});
