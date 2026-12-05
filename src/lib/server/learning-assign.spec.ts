// Assigned learning over the real migrations (node:sqlite) and the fixture rota (placeholder
// names): giving is checked on the server, progress is read from the existing tables and never
// stored twice, a link is ticked only by its own person, ending keeps the row, and For you shows
// a person only their own open items. Nothing here writes the Training tab.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listPeople, upsertSnapshot } from './db';
import { createDocument, publish } from './documents';
import { forYou } from './for-you';
import { livePath } from './training-paths';
import { markLesson } from './courses';
import { getTrainingLinks } from './training-links';
import {
	assignedFor,
	assignLearning,
	boardFor,
	catalogue,
	endAssignment,
	openAssigned,
	resolveThing,
	tickLink
} from './learning-assign';

const NOW = new Date('2027-03-01T15:00:00Z');
const TODAY = '2027-03-01';
let db: ReturnType<typeof memoryD1>;
let sam: string;
let pat: string;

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

async function course() {
	const r = await createDocument(
		db,
		{ kind: 'course', slug: 'test', title: 'Course test', body: '', meta: META },
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	await publish(db, r.doc.id, 'Pat');
}

async function guide() {
	await db
		.prepare(
			`INSERT INTO wiki_pages (id, slug, title, body, created_at, updated_at, updated_by)
			 VALUES ('g1', 'sound/basics', 'Sound basics', 'Words.', 'x', 'x', 'Import')`
		)
		.run();
}

const anyLink = async () => {
	const l = await getTrainingLinks(db);
	return l.guides.find((g) => g.href.startsWith('https://'))!;
};

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	[sam, pat] = (await listPeople(db)).map((p) => p.rota);
});

describe('giving', () => {
	it('gives a course to several people, once each, and a repeat is a no-op', async () => {
		await course();
		const r = await assignLearning(
			db,
			{ by: 'Lead', kind: 'course', ref: 'test', to: [sam, pat], due: '2027-03-10', note: 'Soon' },
			NOW
		);
		expect(r).toMatchObject({ ok: true, given: 2, skipped: 0 });
		const again = await assignLearning(
			db,
			{ by: 'Lead', kind: 'course', ref: 'test', to: [sam, 'Nobody Here'] },
			NOW
		);
		expect(again).toMatchObject({ ok: true, given: 0, skipped: 1 });
		const [mine] = await assignedFor(db, sam, TODAY);
		expect(mine).toMatchObject({ title: 'Course test', note: 'Soon', due: '2027-03-10' });
	});

	it('refuses a thing that is not there, a bad date, and an empty list', async () => {
		expect(
			await assignLearning(db, { by: 'Lead', kind: 'course', ref: 'nope', to: [sam] }, NOW)
		).toMatchObject({ ok: false, status: 404 });
		await course();
		expect(
			await assignLearning(
				db,
				{ by: 'Lead', kind: 'course', ref: 'test', to: [sam], due: '2027-02-01' },
				NOW
			)
		).toMatchObject({ ok: false, status: 400 });
		expect(
			await assignLearning(db, { by: 'Lead', kind: 'course', ref: 'test', to: ['Stranger'] }, NOW)
		).toMatchObject({ ok: false, status: 400 });
		expect(
			await assignLearning(db, { by: '', kind: 'course', ref: 'test', to: [sam] }, NOW)
		).toMatchObject({ ok: false });
		expect(
			await assignLearning(db, { by: 'Lead', kind: 'bad', ref: 'test', to: [sam] }, NOW)
		).toMatchObject({ ok: false });
	});

	it('a link can only be one already in the training links', async () => {
		expect(await resolveThing(db, 'link', 'https://example.com/anything')).toBeNull();
		const g = await anyLink();
		expect(await resolveThing(db, 'link', g.href)).toMatchObject({ title: g.title });
		expect(await resolveThing(db, 'guide', 'missing')).toBeNull();
		expect(await resolveThing(db, 'path', 'sound')).not.toBeNull();
		expect(await resolveThing(db, 'path', 'tuba')).toBeNull();
	});

	it('the picker lists courses, paths, guides and links', async () => {
		await course();
		await guide();
		const kinds = new Set((await catalogue(db)).map((t) => t.kind));
		expect([...kinds].sort()).toEqual(['course', 'guide', 'link', 'path']);
	});
});

describe('progress is read, never stored', () => {
	it('a course moves from not started to started to done through course tables', async () => {
		await course();
		await assignLearning(db, { by: 'Lead', kind: 'course', ref: 'test', to: [sam] }, NOW);
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('assigned');
		await markLesson(db, sam, 'test', 'one', true);
		const [a] = await assignedFor(db, sam, TODAY);
		expect(a).toMatchObject({ state: 'started', detail: '1 of 2 lessons' });
		await db
			.prepare(
				`INSERT INTO course_attempts (id, person, course, score, passed, at) VALUES ('a1', ?, 'test', 100, 1, 'x')`
			)
			.bind(sam)
			.run();
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('done');
	});

	it('a guide follows reading_progress', async () => {
		await guide();
		await assignLearning(db, { by: 'Lead', kind: 'guide', ref: 'sound/basics', to: [sam] }, NOW);
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('assigned');
		await db
			.prepare(
				`INSERT INTO reading_progress (person, page_id, percent, at_block, updated_at) VALUES (?, 'g1', 40, 2, 'x')`
			)
			.bind(sam)
			.run();
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('started');
		await db
			.prepare(`UPDATE reading_progress SET percent = 100, read_at = 'x' WHERE person = ?`)
			.bind(sam)
			.run();
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('done');
	});

	it('a path follows training_progress and writes nothing to it', async () => {
		const path = await livePath(db, 'sound');
		await assignLearning(db, { by: 'Lead', kind: 'path', ref: 'sound', to: [sam] }, NOW);
		await db
			.prepare(
				`INSERT INTO training_progress (id, person, job, step_id, kind, done_at, done_by)
				 VALUES ('t1', ?, 'sound', ?, 'guide', 'x', 'Lead')`
			)
			.bind(sam, path.steps[0].id)
			.run();
		const [a] = await assignedFor(db, sam, TODAY);
		expect(a.state).toBe('started');
		expect(a.detail).toBe(`1 of ${path.steps.length} steps`);
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM training_progress`)
			.first<{ n: number }>();
		expect(n?.n).toBe(1);
	});

	it('a link is ticked by its own person only, and can be taken back', async () => {
		const g = await anyLink();
		await assignLearning(db, { by: 'Lead', kind: 'link', ref: g.href, to: [sam] }, NOW);
		const [a] = await assignedFor(db, sam, TODAY);
		expect(await tickLink(db, pat, a.id, true, NOW)).toBe(false);
		expect(await tickLink(db, sam, a.id, true, NOW)).toBe(true);
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('done');
		await tickLink(db, sam, a.id, false, NOW);
		expect((await assignedFor(db, sam, TODAY))[0].state).toBe('assigned');
	});
});

describe('the board and the calm words', () => {
	it('one state per person; a passed date is a plain fact, and done is never past', async () => {
		await course();
		await assignLearning(
			db,
			{ by: 'Lead', kind: 'course', ref: 'test', to: [sam], due: '2027-03-02' },
			new Date('2027-03-01T10:00:00Z')
		);
		let board = await boardFor(db, '2027-03-01');
		expect(board.find((p) => p.person === sam)?.state).toBe('assigned');
		expect(board.find((p) => p.person === pat)?.state).toBe('none');
		board = await boardFor(db, '2027-03-05');
		expect(board.find((p) => p.person === sam)?.state).toBe('past');
		expect(board.find((p) => p.person === sam)?.items[0].dueWords).toMatch(/^Past the date/);
		await markLesson(db, sam, 'test', 'one', true);
		await markLesson(db, sam, 'test', 'two', true);
		// Lessons alone are not a pass: still started, still past.
		expect((await boardFor(db, '2027-03-05')).find((p) => p.person === sam)?.state).toBe('past');
	});
});

describe('ending and privacy', () => {
	it('ending takes it off the list and the board but keeps the row; an ended one can be given again', async () => {
		await course();
		await assignLearning(db, { by: 'Lead', kind: 'course', ref: 'test', to: [sam] }, NOW);
		const [a] = await assignedFor(db, sam, TODAY);
		expect(await endAssignment(db, a.id, 'Lead', NOW)).toBe(true);
		expect(await endAssignment(db, a.id, 'Lead', NOW)).toBe(false);
		expect(await assignedFor(db, sam, TODAY)).toEqual([]);
		const rows = await db
			.prepare(`SELECT ended_at FROM learning_assigned`)
			.all<{ ended_at: string }>();
		expect(rows.results).toHaveLength(1);
		expect(rows.results[0].ended_at).toBeTruthy();
		expect(
			await assignLearning(db, { by: 'Lead', kind: 'course', ref: 'test', to: [sam] }, NOW)
		).toMatchObject({ given: 1 });
	});

	it('audit rows hold ids and counts, never names or words', async () => {
		await course();
		await assignLearning(
			db,
			{ by: 'Lead', kind: 'course', ref: 'test', to: [sam], note: 'Secret words' },
			NOW
		);
		const rows = await db
			.prepare(`SELECT detail FROM audit WHERE action = 'learning.assign'`)
			.all<{ detail: string }>();
		expect(rows.results).toHaveLength(1);
		expect(rows.results[0].detail).not.toContain(sam);
		expect(rows.results[0].detail).not.toContain('Secret');
	});

	it('For you shows a person only their own open items, and drops done ones', async () => {
		const g = await anyLink();
		await assignLearning(
			db,
			{ by: 'Lead', kind: 'link', ref: g.href, to: [sam], note: 'Try this' },
			NOW
		);
		const view = (rota: string) => ({
			rota,
			roles: ['volunteer'] as const,
			today: TODAY,
			now: NOW.toISOString()
		});
		const mine = (await forYou(db, view(sam))).items.filter((i) => i.kind === 'assigned');
		expect(mine).toHaveLength(1);
		expect(mine[0].title).toContain(g.title);
		expect((await forYou(db, view(pat))).items.filter((i) => i.kind === 'assigned')).toEqual([]);
		const [a] = await assignedFor(db, sam, TODAY);
		await tickLink(db, sam, a.id, true, NOW);
		expect(await openAssigned(db, sam, TODAY)).toEqual([]);
	});
});
