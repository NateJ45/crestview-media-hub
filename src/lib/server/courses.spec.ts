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
	passedCourses,
	progressByCourse,
	submitQuiz
} from './courses';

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
		const fail = await submitQuiz(db, 'Sam', 'test', { q1: 1, q2: 0 });
		expect(fail.ok && fail.marked).toMatchObject({ score: 0, passed: false });
		const pass = await submitQuiz(db, 'Sam', 'test', { q1: 0, q2: '1' });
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
		expect(await submitQuiz(db, 'Sam', 'empty', {})).toMatchObject({ ok: false, status: 400 });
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
});
