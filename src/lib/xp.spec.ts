// XP is derived, never stored: the same facts always give the same events, undone work simply
// stops counting, a failed quiz earns nothing, and levels only go up with XP.
import { describe, expect, it } from 'vitest';
import {
	LEVELS,
	MAX_LEVEL,
	XP_SOURCES,
	emptyFacts,
	levelFor,
	nextQuests,
	passInfo,
	quizPassPoints,
	stepPoints,
	trainedLevel,
	xpEvents,
	xpHistory,
	xpTotals,
	type XpFacts
} from './xp.js';

const facts = (f: Partial<XpFacts>): XpFacts => ({ ...emptyFacts(), ...f });
const total = (f: Partial<XpFacts>) => xpTotals(xpEvents(facts(f))).total;

describe('step points', () => {
	it('pays more for a coordinator sign-off than a tick, and nothing twice for a course step', () => {
		expect(stepPoints('guide')).toBe(10);
		expect(stepPoints('video')).toBe(10);
		expect(stepPoints('shadow')).toBe(30);
		expect(stepPoints('beside')).toBe(40);
		expect(stepPoints('alone')).toBe(60);
		expect(stepPoints('course')).toBe(0);
		expect(stepPoints('alone')).toBeGreaterThan(stepPoints('guide'));
	});

	it('counts done steps by source and skips course steps', () => {
		const ev = xpEvents(
			facts({
				steps: [
					{ job: 'sound', stepId: 'a', kind: 'guide', at: '2026-10-01T10:00:00Z' },
					{ job: 'sound', stepId: 'b', kind: 'shadow', at: '2026-10-08T10:00:00Z' },
					{ job: 'sound', stepId: 'c', kind: 'course', at: '' }
				]
			})
		);
		expect(ev.map((e) => [e.source, e.points])).toEqual([
			['step-self', 10],
			['step-signed', 30]
		]);
	});
});

describe('quizzes', () => {
	const at = (n: number) => `2026-11-0${n}T10:00:00Z`;
	it('a fail earns nothing', () => {
		const t = total({
			courses: [
				{
					slug: 'c',
					job: null,
					lessonsTotal: 2,
					lessonsDone: 0,
					attempts: [{ score: 40, passed: false, at: at(1) }]
				}
			]
		});
		expect(t).toBe(0);
	});

	it('a first-try pass earns the pass plus the bonus', () => {
		const t = total({
			courses: [
				{
					slug: 'c',
					job: null,
					lessonsTotal: 2,
					lessonsDone: 0,
					attempts: [{ score: 90, passed: true, at: at(1) }]
				}
			]
		});
		expect(t).toBe(XP_SOURCES.quiz.points + XP_SOURCES['quiz-first'].points);
	});

	it('a later pass earns the pass only, and repeats pay nothing more', () => {
		const attempts = [
			{ score: 40, passed: false, at: at(1) },
			{ score: 90, passed: true, at: at(2) },
			{ score: 100, passed: true, at: at(3) }
		];
		expect(passInfo(attempts)).toMatchObject({ firstTry: false });
		const t = total({
			courses: [{ slug: 'c', job: null, lessonsTotal: 2, lessonsDone: 0, attempts }]
		});
		expect(t).toBe(XP_SOURCES.quiz.points);
	});

	it('finishing the lessons as well adds the course bonus', () => {
		const t = total({
			courses: [
				{
					slug: 'c',
					job: null,
					lessonsTotal: 2,
					lessonsDone: 2,
					attempts: [{ score: 90, passed: true, at: at(1) }]
				}
			]
		});
		expect(t).toBe(
			XP_SOURCES.quiz.points + XP_SOURCES['quiz-first'].points + XP_SOURCES.course.points
		);
	});

	it('quizPassPoints says the same before the attempt is stored', () => {
		expect(
			quizPassPoints({ attempts: 0, passedBefore: false, lessonsDone: 2, lessonsTotal: 2 })
		).toBe(90);
		expect(
			quizPassPoints({ attempts: 2, passedBefore: false, lessonsDone: 0, lessonsTotal: 2 })
		).toBe(30);
		expect(
			quizPassPoints({ attempts: 1, passedBefore: true, lessonsDone: 2, lessonsTotal: 2 })
		).toBe(0);
	});
});

describe('paths, training, Sundays, lessons', () => {
	it('a finished path pays once, a half path pays nothing extra', () => {
		const half = total({ paths: [{ job: 'sound', total: 4, done: 2, lastAt: '' }] });
		const full = total({ paths: [{ job: 'sound', total: 4, done: 4, lastAt: '2026-11-01' }] });
		expect(half).toBe(0);
		expect(full).toBe(XP_SOURCES.path.points);
		expect(total({ paths: [{ job: 'sound', total: 0, done: 0, lastAt: '' }] })).toBe(0);
	});

	it('Training and Trained stack, and carry the date of the last sign-off', () => {
		const ev = xpEvents(
			facts({
				training: { sound: 'Trained' },
				steps: [{ job: 'sound', stepId: 'a', kind: 'alone', at: '2026-11-08T10:00:00Z' }]
			})
		);
		const train = ev.filter((e) => e.source === 'training' || e.source === 'trained');
		expect(train.map((e) => e.points)).toEqual([50, 150]);
		expect(train.every((e) => e.at === '2026-11-08T10:00:00Z')).toBe(true);
		expect(total({ training: { camera: 'Training' } })).toBe(50);
		expect(total({ training: { camera: '' } })).toBe(0);
	});

	it('counts each Sunday and lesson once', () => {
		expect(total({ sundays: ['2026-11-01', '2026-11-01', '2026-11-08'] })).toBe(40);
		expect(
			total({
				lessons: [
					{ course: 'c', lessonId: 'a', at: '' },
					{ course: 'c', lessonId: 'b', at: '' }
				]
			})
		).toBe(10);
	});

	it('pays each uploaded shoot once, under its own source', () => {
		const t = xpTotals(
			xpEvents(
				facts({
					shoots: [
						{ id: 's1', at: '2026-11-07T18:00:00Z' },
						{ id: 's2', at: '2026-11-21T18:00:00Z' }
					]
				})
			)
		);
		expect(t.total).toBe(2 * XP_SOURCES.shoot.points);
		expect(t.bySource.shoot).toEqual({ points: 60, count: 2 });
	});

	it('Photo and Video are Trained when their path is finished, booth jobs follow the tab', () => {
		expect(trainedLevel('photo', '', true)).toBe('Trained');
		expect(trainedLevel('sound', '', true)).toBe('');
		expect(trainedLevel('sound', 'Training', true)).toBe('Training');
		expect(trainedLevel('video', '', false)).toBe('');
	});

	it('is derived: undoing a step just stops counting, and nothing is negative', () => {
		const withStep = facts({
			steps: [{ job: 'sound', stepId: 'a', kind: 'guide', at: '2026-11-01' }]
		});
		const undone = facts({});
		expect(xpTotals(xpEvents(withStep)).total).toBe(10);
		expect(xpTotals(xpEvents(undone)).total).toBe(0);
		for (const e of xpEvents(withStep)) expect(e.points).toBeGreaterThan(0);
	});

	it('totals by source add up', () => {
		const t = xpTotals(
			xpEvents(
				facts({ sundays: ['2026-11-01'], lessons: [{ course: 'c', lessonId: 'a', at: '' }] })
			)
		);
		expect(t.total).toBe(25);
		expect(t.bySource.sunday).toEqual({ points: 20, count: 1 });
		expect(t.bySource.lesson).toEqual({ points: 5, count: 1 });
	});
});

describe('levels', () => {
	it('has ten levels with rising thresholds and original titles', () => {
		expect(LEVELS).toHaveLength(10);
		expect(MAX_LEVEL).toBe(10);
		for (let i = 1; i < LEVELS.length; i++) expect(LEVELS[i].at).toBeGreaterThan(LEVELS[i - 1].at);
		expect(LEVELS[0].at).toBe(0);
		// The early levels are quick: the gap grows.
		expect(LEVELS[1].at - LEVELS[0].at).toBeLessThan(LEVELS[9].at - LEVELS[8].at);
	});

	it('uses team titles that fit every team, not one desk', () => {
		const titles = LEVELS.map((l) => l.title);
		expect(new Set(titles).size).toBe(titles.length);
		for (const t of titles) {
			expect(t).not.toMatch(/operator|cable|board|show|production|director|camera|sound/i);
		}
	});

	it('finds the level and the way to the next', () => {
		expect(levelFor(0).def.level).toBe(1);
		expect(levelFor(49).def.level).toBe(1);
		expect(levelFor(50).def.level).toBe(2);
		const l = levelFor(100);
		expect(l.def.level).toBe(2);
		expect(l.into).toBe(50);
		expect(l.toNext).toBe(50);
		expect(l.fraction).toBeCloseTo(0.5);
	});

	it('tops out at the last level with a full gauge', () => {
		const l = levelFor(99999);
		expect(l.def.level).toBe(10);
		expect(l.next).toBeNull();
		expect(l.fraction).toBe(1);
		expect(levelFor(-5).def.level).toBe(1);
	});

	it('never goes down as XP goes up', () => {
		let last = 0;
		for (let xp = 0; xp < 4000; xp += 7) {
			const lv = levelFor(xp).def.level;
			expect(lv).toBeGreaterThanOrEqual(last);
			last = lv;
		}
	});
});

describe('history', () => {
	it('buckets by month, puts the rest in the base, and only rises', () => {
		const ev = xpEvents(
			facts({
				sundays: ['2026-06-07', '2026-09-06', '2026-11-01', '2026-11-08'],
				training: { sound: 'Training' }
			})
		);
		const h = xpHistory(ev, '2026-11-20', 3);
		expect(h.map((p) => p.month)).toEqual(['2026-09', '2026-10', '2026-11']);
		// June (before the window) and the undated Training event sit in the starting total.
		expect(h[0].total).toBe(20 + 50 + 20);
		expect(h[2].gained).toBe(40);
		expect(h[2].total).toBe(130);
		for (let i = 1; i < h.length; i++) expect(h[i].total).toBeGreaterThanOrEqual(h[i - 1].total);
	});
});

describe('quests', () => {
	const base = {
		paths: [
			{
				job: 'sound' as const,
				label: 'Sound',
				level: 'Training',
				next: { id: 'shadow', title: 'Shadow someone', kind: 'shadow' as const }
			}
		],
		courses: [
			{
				slug: 'desk',
				title: 'Desk basics',
				state: 'started' as const,
				nextLessonId: 'l2',
				nextLessonTitle: 'Gain',
				attempts: 0
			},
			{
				slug: 'cams',
				title: 'Cameras',
				state: 'lessons-done' as const,
				nextLessonId: null,
				nextLessonTitle: '',
				attempts: 1
			}
		]
	};

	it('offers three different kinds with their XP and a link straight there', () => {
		const q = nextQuests(base);
		expect(q.map((x) => x.type)).toEqual(['lesson', 'quiz', 'signoff']);
		expect(q[0]).toMatchObject({ xp: 5, href: '/my/learn/c/desk/l2' });
		expect(q[1]).toMatchObject({ xp: 30, href: '/my/learn/c/cams/quiz' });
		expect(q[1].title).toContain('again');
		expect(q[2]).toMatchObject({ xp: 30, href: '/my/learn/paths?job=sound' });
	});

	it('a first quiz includes the first-try bonus, a trained job offers no step', () => {
		const q = nextQuests({
			paths: [{ ...base.paths[0], level: 'Trained' }],
			courses: [{ ...base.courses[1], attempts: 0 }]
		});
		expect(q).toHaveLength(1);
		expect(q[0].xp).toBe(50);
	});

	it('is empty when there is nothing to do, and never more than the max', () => {
		expect(nextQuests({ paths: [], courses: [] })).toEqual([]);
		expect(nextQuests(base, 2)).toHaveLength(2);
	});
});
