// Courses over the real migrations (node:sqlite): published only, lesson ticks, quiz attempts
// marked on the server, and the seed script's SQL. Placeholder names and content only.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish, saveDraft } from './documents';
import {
	attempts,
	lessonMarks,
	liveCourse,
	liveCourses,
	markLesson,
	openDraw,
	passedCourses,
	progressByCourse,
	submitCheck,
	submitQuiz,
	requestChange,
	tickChecked
} from './courses';
import { beingChecked, seeded } from '#lib/courses.js';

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

/** One exam attempt the way the page does it: open a draw, then submit against it. */
async function take(person: string, slug: string, answers: Record<string, unknown>) {
	const c = await liveCourse(db, slug);
	if (!c) return submitQuiz(db, person, slug, 'none', answers);
	const d = await openDraw(db, person, c);
	return submitQuiz(db, person, slug, d.id, answers);
}

async function course(slug = 'test', meta: unknown = META, live = true) {
	const r = await createDocument(
		db,
		{
			kind: 'course',
			slug,
			title: `Course ${slug}`,
			body: '',
			meta: meta as Record<string, unknown>
		},
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	if (live) await publish(db, r.doc.id, 'Pat');
	return r.doc;
}

beforeEach(() => {
	db = memoryD1();
});

describe('live courses', () => {
	it('lists only published courses whose meta checks out, in order', async () => {
		await course('b', { ...META, order: 2 });
		await course('a', { ...META, order: 1 });
		await course('draft', META, false);
		await course('broken', { ...META, summary: '' });
		expect((await liveCourses(db)).map((c) => c.slug)).toEqual(['a', 'b']);
		expect(await liveCourse(db, 'draft')).toBeNull();
	});

	it('shows the live copy, not unpublished edits', async () => {
		const d = await course();
		await saveDraft(
			db,
			d.id,
			{ title: 'Changed', body: '', meta: META, expectedUpdatedAt: d.updatedAt },
			'Pat'
		);
		expect((await liveCourse(db, 'test'))?.title).toBe('Course test');
	});
});

describe('lesson ticks', () => {
	it('ticks once, takes back without deleting, and refuses unknown lessons', async () => {
		await course();
		expect((await markLesson(db, 'Sam', 'test', 'one', true)).ok).toBe(true);
		await markLesson(db, 'Sam', 'test', 'one', true);
		expect(await lessonMarks(db, 'Sam')).toHaveLength(1);
		await markLesson(db, 'Sam', 'test', 'one', false);
		expect(await lessonMarks(db, 'Sam')).toHaveLength(0);
		expect(db.raw.prepare('SELECT count(*) AS n FROM course_progress').get()).toEqual({ n: 1 });
		expect(await markLesson(db, 'Sam', 'test', 'nope', true)).toMatchObject({
			ok: false,
			status: 404
		});
		expect(await markLesson(db, 'Sam', 'missing', 'one', true)).toMatchObject({
			ok: false,
			status: 404
		});
	});
});

describe('quiz attempts', () => {
	it('marks on the server, keeps every attempt, and counts a pass', async () => {
		await course();
		const fail = await take('Sam', 'test', { q1: 1, q2: 0 });
		expect(fail.ok && fail.marked).toMatchObject({ score: 0, passed: false });
		const pass = await take('Sam', 'test', { q1: 0, q2: '1' });
		expect(pass.ok && pass.marked).toMatchObject({ score: 100, passed: true });
		expect(await attempts(db, 'Sam')).toHaveLength(2);
		expect([...(await passedCourses(db, 'Sam'))]).toEqual(['test']);
		expect([...(await passedCourses(db, 'Pat'))]).toEqual([]);
		const courses = await liveCourses(db);
		await markLesson(db, 'Sam', 'test', 'one', true);
		const p = progressByCourse(courses, await lessonMarks(db), await attempts(db), 'Sam');
		expect(p.test).toMatchObject({ state: 'passed', done: 1, best: 100 });
	});

	it('refuses a course with no questions', async () => {
		await course('empty', { ...META, quiz: { passMark: 80, questions: [] } });
		expect(await take('Sam', 'empty', {})).toMatchObject({ ok: false, status: 400 });
	});
});

describe('scripts/course-seed.mjs', () => {
	const dir = mkdtempSync(join(tmpdir(), 'course-seed-'));
	afterAll(() => rmSync(dir, { recursive: true, force: true }));

	it('writes guides and a published course, and never overwrites an edited one', async () => {
		const drafts = join(dir, 'drafts');
		mkdirSync(join(drafts, 'placeholder-101'), { recursive: true });
		writeFileSync(
			join(drafts, 'placeholder-101', 'course.json'),
			JSON.stringify({
				slug: 'placeholder-101',
				title: 'Placeholder 101',
				summary: 'Made up.',
				job: 'sound',
				order: 1,
				lessons: [
					{
						id: 'first',
						file: '01.md',
						minutes: 3,
						links: [{ label: 'V', href: 'https://example.com' }]
					}
				],
				quiz: {
					passMark: 80,
					questions: [{ id: 'q1', prompt: 'P', choices: ['a', 'b'], answer: 1, why: 'b' }]
				}
			})
		);
		writeFileSync(
			join(drafts, 'placeholder-101', '01.md'),
			'---\ntitle: First lesson\nsummary: Short.\ncheck: confirm it\n---\n\n## Hello\n\nText.\n'
		);
		const out = join(dir, 'out.sql');
		const log = execFileSync(process.execPath, ['scripts/course-seed.mjs', drafts, out], {
			encoding: 'utf8'
		});
		expect(log).toMatch(/1 courses, 1 lessons, 1 questions/);
		expect(log).not.toMatch(/Text\./);
		const sql = readFileSync(out, 'utf8');
		db.raw.exec(sql);

		const c = await liveCourse(db, 'placeholder-101');
		expect(c?.meta.lessons[0]).toMatchObject({ id: 'first', guide: 'learn/placeholder-101/first' });
		const slugs = db.raw.prepare(`SELECT slug, area FROM wiki_pages ORDER BY slug`).all();
		expect(slugs).toEqual([
			{ slug: 'learn', area: 'course' },
			{ slug: 'learn/placeholder-101', area: 'course' },
			{ slug: 'learn/placeholder-101/first', area: 'course' }
		]);

		db.raw.exec(`UPDATE documents SET title = 'Edited', updated_by = 'Pat' WHERE kind = 'course'`);
		db.raw.exec(sql);
		expect(db.raw.prepare(`SELECT title FROM documents WHERE kind = 'course'`).get()).toEqual({
			title: 'Edited'
		});
	});

	const seedDraft = (name: string, course: unknown, lessonFile = '01.md') => {
		const drafts = join(dir, name);
		mkdirSync(join(drafts, 'p-new'), { recursive: true });
		writeFileSync(join(drafts, 'p-new', 'course.json'), JSON.stringify(course));
		writeFileSync(
			join(drafts, 'p-new', lessonFile),
			'---\ntitle: First\nsummary: Short.\n---\n\nText.\n'
		);
		const out = join(dir, `${name}.sql`);
		const run = () =>
			execFileSync(process.execPath, ['scripts/course-seed.mjs', drafts, out], {
				encoding: 'utf8',
				stdio: ['ignore', 'pipe', 'pipe']
			});
		return { out, run };
	};

	it('seeds the new question format and it round-trips through cleanCourseMeta', async () => {
		const { cleanCourseMeta } = await import('#lib/courses.js');
		const { out, run } = seedDraft('drafts-new', {
			slug: 'p-new',
			title: 'Placeholder new',
			summary: 'Made up.',
			job: 'sound',
			level: 'Advanced',
			order: 2,
			lessons: [
				{
					id: 'first',
					file: '01.md',
					minutes: 3,
					check: {
						questions: [
							{ id: 'c1', prompt: 'One?', choices: ['a', 'b'], answer: 1, why: 'b', checked: true },
							{
								id: 'c2',
								type: 'many',
								prompt: 'Many?',
								choices: ['a', 'b', 'c'],
								answer: [2, 0],
								why: 'a and c'
							},
							{ id: 'c3', type: 'order', prompt: 'Order?', choices: ['x', 'y', 'z'], why: 'xyz' }
						]
					}
				}
			],
			quiz: {
				draw: 2,
				questions: ['e1', 'e2', 'e3'].map((id) => ({
					id,
					prompt: 'P',
					choices: ['a', 'b'],
					answer: 0,
					why: 'a'
				}))
			}
		});
		const log = run();
		expect(log).toMatch(/1 courses, 1 lessons, 3 questions, 3 check questions/);
		expect(log).toMatch(/5 questions not checked by a person yet/);
		const fresh = memoryD1();
		fresh.raw.exec(readFileSync(out, 'utf8'));
		const c = await liveCourse(fresh, 'p-new');
		expect(c?.meta.level).toBe('Advanced');
		expect(c?.meta.quiz).toMatchObject({ passMark: 85, draw: 2 });
		const check = c!.meta.lessons[0].check!.questions;
		expect(check.map((q) => q.type)).toEqual(['one', 'many', 'order']);
		expect(check[1].answer).toEqual([0, 2]);
		expect(check[2].answer).toBeUndefined();
		expect(check[0].checked).toBe(true);
		const again = cleanCourseMeta(JSON.parse(JSON.stringify(c!.meta)));
		expect(again.ok && again.meta).toEqual(c!.meta);
	});

	it('refuses bad new-format drafts with a reason and writes nothing', () => {
		const q = { prompt: 'P', choices: ['a', 'b'], why: 'w' };
		const bad = (check: unknown[], pool: unknown[] = [{ id: 'e1', answer: 0, ...q }]) =>
			seedDraft(`drafts-bad-${Math.random().toString(36).slice(2, 6)}`, {
				slug: 'p-new',
				title: 'T',
				summary: 'S',
				lessons: [{ id: 'first', file: '01.md', minutes: 3, check: { questions: check } }],
				quiz: { questions: pool }
			});
		const fails = (d: { run: () => string }, re: RegExp) => {
			try {
				d.run();
				expect.unreachable();
			} catch (e) {
				expect(String((e as { stderr?: string }).stderr)).toMatch(re);
			}
		};
		// many with a repeated index; order with a repeated choice; an id used in the check and the pool
		fails(bad([{ id: 'c1', type: 'many', answer: [1, 1], ...q }]), /distinct choice numbers/);
		fails(bad([{ id: 'c1', type: 'order', ...q, choices: ['a', 'a'] }]), /no two choices the same/);
		fails(bad([{ id: 'e1', answer: 0, ...q }]), /repeated id/);
		fails(bad([{ id: 'c1', type: 'sideways', answer: 0, ...q }]), /type must be/);
	});
});

describe('pooled exams', () => {
	const pool = Array.from({ length: 5 }, (_, i) => ({
		id: `p${i}`,
		prompt: `Pool ${i}`,
		choices: ['a', 'b'],
		answer: 0,
		why: 'A.'
	}));
	const POOLED = { ...META, quiz: { passMark: 85, draw: 3, questions: pool } };
	const all = Object.fromEntries(pool.map((q) => [q.id, 0]));

	it('keeps an open draw across reloads and marks only its questions', async () => {
		await course('pool', POOLED);
		const c = (await liveCourse(db, 'pool'))!;
		const d = await openDraw(db, 'Sam', c, new Date(), seeded('x'));
		expect(d.ids).toHaveLength(3);
		expect(await openDraw(db, 'Sam', c)).toEqual(d); // a reload shows the same questions
		expect((await openDraw(db, 'Pat', c)).id).not.toBe(d.id); // everyone has their own
		const r = await submitQuiz(db, 'Sam', 'pool', d.id, all);
		expect(r.ok && r.marked).toMatchObject({ total: 3, right: 3, passed: true });
		expect(r.ok && r.marked.results.map((x) => x.id)).toEqual(d.ids);
		const row = db.raw.prepare('SELECT drawn FROM course_attempts').get() as { drawn: string };
		expect(JSON.parse(row.drawn)).toEqual(d.ids);
		// The draw is used: the same submit again marks nothing and stores nothing.
		expect(await submitQuiz(db, 'Sam', 'pool', d.id, all)).toMatchObject({
			ok: false,
			status: 409
		});
		expect(await attempts(db, 'Sam')).toHaveLength(1);
		// The next visit gets a fresh draw.
		expect((await openDraw(db, 'Sam', c)).id).not.toBe(d.id);
	});

	it("refuses someone else's draw, and a draw that no longer fits the course", async () => {
		const doc = await course('pool', POOLED);
		const c = (await liveCourse(db, 'pool'))!;
		const d = await openDraw(db, 'Sam', c);
		expect(await submitQuiz(db, 'Pat', 'pool', d.id, all)).toMatchObject({
			ok: false,
			status: 409
		});
		// An editor takes a drawn question out of the pool and publishes.
		const gone = d.ids[0];
		const meta = {
			...POOLED,
			quiz: { ...POOLED.quiz, questions: pool.filter((q) => q.id !== gone) }
		};
		await saveDraft(db, doc.id, { title: 'Course pool', meta }, 'Pat');
		await publish(db, doc.id, 'Pat');
		expect(await submitQuiz(db, 'Sam', 'pool', d.id, all)).toMatchObject({
			ok: false,
			status: 409
		});
		const fresh = await openDraw(db, 'Sam', (await liveCourse(db, 'pool'))!);
		expect(fresh.id).not.toBe(d.id);
		expect(fresh.ids).not.toContain(gone);
	});
});

describe('lesson checks', () => {
	const CHECKED = {
		...META,
		lessons: [
			{
				...META.lessons[0],
				check: {
					questions: [
						{ id: 'c1', prompt: 'C1', choices: ['a', 'b'], answer: 1, why: 'B.' },
						{
							id: 'c2',
							type: 'many',
							prompt: 'C2',
							choices: ['a', 'b', 'c'],
							answer: [0, 2],
							why: 'AC.'
						}
					]
				}
			},
			META.lessons[1]
		]
	};

	it('ticks the lesson only on a pass, and a reading tick is refused for it', async () => {
		await course('chk', CHECKED);
		expect(await markLesson(db, 'Sam', 'chk', 'one', true)).toMatchObject({
			ok: false,
			status: 400
		});
		const miss = await submitCheck(db, 'Sam', 'chk', 'one', { c1: 1, c2: ['0'] });
		expect(miss).toMatchObject({ ok: true, ticked: false, marked: { right: 1, passed: false } });
		expect(await lessonMarks(db, 'Sam')).toHaveLength(0);
		const pass = await submitCheck(db, 'Sam', 'chk', 'one', { c1: '1', c2: ['0', '2'] });
		expect(pass).toMatchObject({ ok: true, ticked: true });
		expect((await lessonMarks(db, 'Sam')).map((m) => m.lessonId)).toEqual(['one']);
		// The lesson with no check still takes a reading tick; tries are never stored.
		expect(await markLesson(db, 'Sam', 'chk', 'two', true)).toMatchObject({ ok: true });
		expect(await submitCheck(db, 'Sam', 'chk', 'two', {})).toMatchObject({
			ok: false,
			status: 400
		});
		expect(await attempts(db, 'Sam')).toHaveLength(0);
	});
});

describe('being checked', () => {
	it('ticks questions checked with history, and puts the tick live when nothing else waits', async () => {
		const doc = await course('rev', META);
		const r = await tickChecked(db, 'rev', ['q1', 'nope'], 'Pat');
		expect(r).toMatchObject({ ok: true });
		const live = (await liveCourse(db, 'rev'))!;
		expect(live.meta.quiz.questions.map((q) => q.checked)).toEqual([true, false]);
		const revs = db.raw
			.prepare('SELECT action, note FROM document_revisions WHERE document_id = ? ORDER BY id')
			.all(doc.id);
		expect(revs.slice(-2)).toEqual([
			{ action: 'save', note: 'Checked 1 question' },
			{ action: 'publish', note: 'Checked 1 question' }
		]);
		// With someone's unpublished edit waiting, the tick stays in the working copy.
		await saveDraft(db, doc.id, { title: 'Renamed', meta: META }, 'Pat');
		expect(await tickChecked(db, 'rev', ['q2'], 'Pat')).toMatchObject({ ok: true });
		expect((await liveCourse(db, 'rev'))!.meta.quiz.questions[1].checked).toBe(false);
		expect(await tickChecked(db, 'rev', ['nope'], 'Pat')).toMatchObject({ ok: false, status: 400 });
		expect(await tickChecked(db, 'missing', ['q1'], 'Pat')).toMatchObject({
			ok: false,
			status: 404
		});
		expect(await tickChecked(db, 'rev', ['q1'], 'Pat', 'stale')).toMatchObject({
			ok: false,
			status: 409
		});
	});
});

describe('needs a change', () => {
	it('stores a first-name note on an unchecked question, keeps it unchecked, and clears it on a tick', async () => {
		const doc = await course('chg', META);
		const r = await requestChange(db, 'chg', 'q2', '  Reword   the first choice ', 'Pat Smith');
		expect(r).toMatchObject({ ok: true });
		const live = (await liveCourse(db, 'chg'))!;
		const q2 = live.meta.quiz.questions[1];
		expect(q2.checked).toBe(false);
		expect(q2.review).toMatchObject({ note: 'Reword the first choice', by: 'Pat' });
		// The history says a change was asked for, never what it said.
		const revs = db.raw
			.prepare('SELECT note FROM document_revisions WHERE document_id = ?')
			.all(doc.id) as { note: string }[];
		expect(revs.some((x) => x.note === 'A reviewer asked for a change to a question')).toBe(true);
		expect(JSON.stringify(revs)).not.toContain('Reword');
		// Still unchecked, so "being checked" still shows.
		expect(beingChecked(live.meta)).toBe(true);
		await tickChecked(db, 'chg', ['q2'], 'Pat');
		expect((await liveCourse(db, 'chg'))!.meta.quiz.questions[1].review).toBeUndefined();
	});
	it('refuses empty, long, unknown and already-checked questions', async () => {
		await course('chg2', META);
		expect(await requestChange(db, 'chg2', 'q2', '  ', 'Pat')).toMatchObject({
			ok: false,
			status: 400
		});
		expect(await requestChange(db, 'chg2', 'q2', 'x'.repeat(301), 'Pat')).toMatchObject({
			ok: false,
			status: 400
		});
		expect(await requestChange(db, 'chg2', 'nope', 'Hi', 'Pat')).toMatchObject({
			ok: false,
			status: 400
		});
		await tickChecked(db, 'chg2', ['q1'], 'Pat');
		expect(await requestChange(db, 'chg2', 'q1', 'Hi', 'Pat')).toMatchObject({
			ok: false,
			status: 400
		});
		expect(await requestChange(db, 'missing', 'q2', 'Hi', 'Pat')).toMatchObject({
			ok: false,
			status: 404
		});
	});
});
