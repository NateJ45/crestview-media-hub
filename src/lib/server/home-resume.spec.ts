// Module 3's loader over the real migrations (node:sqlite): only a real, visible, unfinished
// thing is stored, finished things drop off, and worship-only and youth readers only see their
// own courses. Placeholder names and content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish } from './documents';
import { liveCourse, markLesson, openDraw } from './courses';
import { getMark } from './home-marks';
import { hideResume, loadResume, markResume } from './home-resume';
import type { ResumeCtx } from './home-resume';
type Who = ResumeCtx;

const T0 = new Date('2026-12-02T10:00:00Z');
const T1 = new Date('2026-12-02T11:00:00Z');

const META = {
	summary: 'Placeholder course.',
	job: null,
	level: 'Beginner',
	order: 1,
	lessons: [
		{ id: 'one', guide: 'learn/test/one', minutes: 4, links: [] },
		{ id: 'two', guide: 'learn/test/two', minutes: 4, links: [] }
	],
	quiz: {
		passMark: 50,
		questions: [
			{ id: 'q1', prompt: 'P1', choices: ['a', 'b'], answer: 0, why: 'A.' },
			{ id: 'q2', prompt: 'P2', choices: ['a', 'b'], answer: 1, why: 'B.' }
		]
	}
};

let db: ReturnType<typeof memoryD1>;
const sam: Who = { person: 'Sam', roles: ['volunteer'] };

async function course(slug: string, meta: Record<string, unknown> = META) {
	const r = await createDocument(
		db,
		{ kind: 'course', slug, title: `Course ${slug}`, body: '', meta },
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	await publish(db, r.doc.id, 'Pat');
}

const load = (c = sam, path = null as { title: string; label: string; job: string } | null) =>
	loadResume(db, { ...c, roles: [...c.roles], path });

beforeEach(() => {
	db = memoryD1();
});

describe('marking where the person is', () => {
	it('stores an unfinished lesson and shows it with its progress', async () => {
		await course('test');
		await markLesson(db, 'Sam', 'test', 'one', true, T0);
		expect(await markResume(db, sam, 'lesson:test/two', T1)).toBe(true);
		expect((await getMark(db, 'Sam', 'resume'))?.value).toBe('lesson:test/two');
		const { resume } = await load();
		expect(resume).toMatchObject({
			kind: 'lesson',
			where: 'Course test',
			href: '/my/learn/c/test/two',
			progress: { done: 1, total: 2 }
		});
	});

	it('ignores junk, unknown courses, unknown lessons and finished lessons', async () => {
		await course('test');
		await markLesson(db, 'Sam', 'test', 'one', true, T0);
		for (const v of [
			'nonsense',
			'lesson:nope/one',
			'lesson:test/zzz',
			'lesson:test/one',
			42,
			'drill:no-such-drill'
		])
			expect(await markResume(db, sam, v, T1)).toBe(false);
		expect(await getMark(db, 'Sam', 'resume')).toBeNull();
	});

	it('moves forward only: an older mark never replaces a newer one', async () => {
		await course('test');
		await markResume(db, sam, 'lesson:test/one', T1);
		await markResume(db, sam, 'lesson:test/two', T0);
		expect((await getMark(db, 'Sam', 'resume'))?.value).toBe('lesson:test/one');
	});

	it('stores nothing without a person', async () => {
		await course('test');
		expect(await markResume(db, { person: '', roles: ['volunteer'] }, 'lesson:test/one', T1)).toBe(
			false
		);
	});
});

describe('what counts as finished', () => {
	it('drops a lesson once it is ticked', async () => {
		await course('test');
		await markResume(db, sam, 'lesson:test/one', T0);
		expect((await load()).resume?.href).toBe('/my/learn/c/test/one');
		await markLesson(db, 'Sam', 'test', 'one', true, T1);
		expect((await load()).resume).toBeNull();
	});

	it('shows a final exam only while its draw is unused, and not once passed', async () => {
		await course('test');
		const c = (await liveCourse(db, 'test'))!;
		await markLesson(db, 'Sam', 'test', 'one', true, T0);
		await markLesson(db, 'Sam', 'test', 'two', true, T0);
		expect(await markResume(db, sam, 'exam:test', T0)).toBe(false);
		const draw = await openDraw(db, 'Sam', c, T0);
		expect(await markResume(db, sam, 'exam:test', T0)).toBe(true);
		expect((await load()).resume).toMatchObject({ kind: 'exam', href: '/my/learn/c/test/quiz' });
		await db
			.prepare(`UPDATE course_draws SET used_at = ? WHERE id = ?`)
			.bind(T1.toISOString(), draw.id)
			.run();
		expect((await load()).resume).toBeNull();
	});

	it('drops an exam once the course is passed', async () => {
		await course('test');
		const c = (await liveCourse(db, 'test'))!;
		await openDraw(db, 'Sam', c, T0);
		await markResume(db, sam, 'exam:test', T0);
		await db
			.prepare(
				`INSERT INTO course_attempts (person, course, score, passed, at) VALUES ('Sam', 'test', 100, 1, ?)`
			)
			.bind(T1.toISOString())
			.run();
		expect((await load()).resume).toBeNull();
	});

	it('drops a drill once any result for it exists, and never marks a played one', async () => {
		expect(await markResume(db, sam, 'drill:on-cue', T0)).toBe(true);
		expect((await load()).resume).toMatchObject({
			kind: 'drill',
			href: '/my/learn/practice/on-cue'
		});
		await db
			.prepare(
				`INSERT INTO practice_results (person, drill, best, last, plays, last_at) VALUES ('Sam', 'on-cue', 3, 3, 1, ?)`
			)
			.bind(T0.toISOString())
			.run();
		expect((await load()).resume).toBeNull();
		expect(await markResume(db, sam, 'drill:on-cue', T1)).toBe(false);
	});

	it('drops a trainer once its check has a result', async () => {
		expect(await markResume(db, sam, 'trainer:desk', T0)).toBe(true);
		expect((await load()).resume).toMatchObject({ kind: 'trainer' });
		await db
			.prepare(
				`INSERT INTO practice_results (person, drill, best, last, plays, last_at) VALUES ('Sam', 'find-the-control', 3, 3, 1, ?)`
			)
			.bind(T0.toISOString())
			.run();
		expect((await load()).resume).toBeNull();
		expect(await markResume(db, sam, 'trainer:desk', T1)).toBe(false);
	});
});

describe('Not now and the rate limit', () => {
	it('hides that one item, and opening it again brings it back', async () => {
		await course('test');
		await markResume(db, sam, 'lesson:test/one', T0);
		expect(await hideResume(db, sam, T1)).toBe(true);
		expect((await load()).resume).toBeNull();
		// Another place is not hidden by the earlier "Not now".
		await markResume(db, sam, 'lesson:test/two', new Date('2026-12-02T12:00:00Z'));
		expect((await load()).resume?.href).toBe('/my/learn/c/test/two');
		// Hide it, then open it again later: it shows again.
		await hideResume(db, sam, new Date('2026-12-02T12:05:00Z'));
		expect((await load()).resume).toBeNull();
		await markResume(db, sam, 'lesson:test/two', new Date('2026-12-02T13:00:00Z'));
		expect((await load()).resume?.href).toBe('/my/learn/c/test/two');
	});

	it('has nothing to hide when nothing is marked', async () => {
		expect(await hideResume(db, sam, T1)).toBe(false);
	});

	it('skips the write when the same place was marked in the last minute', async () => {
		await course('test');
		expect(await markResume(db, sam, 'lesson:test/one', T0)).toBe(true);
		expect(await markResume(db, sam, 'lesson:test/one', new Date(T0.getTime() + 30_000))).toBe(
			false
		);
		expect(await markResume(db, sam, 'lesson:test/one', new Date(T0.getTime() + 90_000))).toBe(
			true
		);
	});
});

describe('who sees what', () => {
	it('keeps drills and trainers to people who may practise', async () => {
		const guest: Who = { person: 'guest:abc', roles: ['guest'] };
		expect(await markResume(db, guest, 'drill:on-cue', T0)).toBe(false);
		expect(await markResume(db, guest, 'trainer:desk', T0)).toBe(false);
	});

	it('shows worship-only readers only worship courses', async () => {
		await course('test');
		await course('band', { ...META, team: 'worship' });
		const worship: Who = { person: 'guest:w1', roles: ['guest', 'worship'] };
		expect(await markResume(db, worship, 'lesson:test/one', T0)).toBe(false);
		expect(await markResume(db, worship, 'lesson:band/one', T0)).toBe(true);
		const out = await load(worship);
		expect(out.resume?.href).toBe('/my/learn/c/band/one');
		expect(out.nexts.every((n) => !n.href.includes('/test/'))).toBe(true);
	});

	it('shows youth readers only youth courses', async () => {
		await course('test');
		await course('youth-social-start');
		const youth: Who = { person: 'guest:y1', roles: ['guest', 'youth:member'] };
		expect(await markResume(db, youth, 'lesson:test/one', T0)).toBe(false);
		expect(await markResume(db, youth, 'lesson:youth-social-start/one', T0)).toBe(true);
	});

	it('rechecks visibility on load, so an old mark for a course no longer visible is hidden', async () => {
		await course('band', { ...META, team: 'worship' });
		await markResume(db, { person: 'Sam', roles: ['volunteer'] }, 'lesson:band/one', T0);
		const lost: Who = { person: 'Sam', roles: ['guest'] };
		expect((await load(lost)).resume).toBeNull();
	});
});

describe('offers', () => {
	it('offers the next lesson of a started course, and the exam when lessons are done', async () => {
		await course('test');
		await markLesson(db, 'Sam', 'test', 'one', true, T0);
		expect((await load()).nexts.map((n) => n.href)).toContain('/my/learn/c/test/two');
		await markLesson(db, 'Sam', 'test', 'two', true, T0);
		expect((await load()).nexts.map((n) => n.href)).toContain('/my/learn/c/test/quiz');
	});

	it('offers the path step and a drill for the job, worded as offers', async () => {
		const path = { title: 'Mic check', label: 'Sound', job: 'sound' };
		const { nexts } = await load(sam, path);
		expect(nexts[0]).toMatchObject({ kind: 'path', href: '/my/learn/paths?job=sound' });
		expect(nexts.some((n) => n.kind === 'drill')).toBe(true);
		for (const n of nexts) expect(n.text).not.toMatch(/haven't|missed|overdue|behind/i);
	});

	it('never throws and offers nothing for nobody', async () => {
		expect(await load({ person: '', roles: ['volunteer'] })).toEqual({ resume: null, nexts: [] });
	});
});
