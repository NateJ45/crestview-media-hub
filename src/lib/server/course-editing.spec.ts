// Writing a course's lessons from the course editor, over the real migrations: a lesson is named, its
// page is made as a draft, and both go out together. Placeholder names and words only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { CourseLesson } from '#lib/courses.js';
import { lessonGuides, lessonsToPublish, publishLessons, startLesson } from './course-editing';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, getDocument, publish, type Doc } from './documents';
import { createPage, getPageById, getPageBySlug, listPages, saveDraft } from './wiki';

const META = {
	summary: 'Placeholder course.',
	job: null,
	level: 'Beginner',
	order: 1,
	lessons: [{ id: 'one', guide: 'sound/one', minutes: 4, links: [] }],
	quiz: { passMark: 85, questions: [] }
};

let db: ReturnType<typeof memoryD1>;
let course: Doc;

const start = (lesson: string, more: Partial<Parameters<typeof startLesson>[2]> = {}) =>
	startLesson(
		db,
		course,
		{ title: course.title, meta: META, expectedUpdatedAt: course.updatedAt, lesson, ...more },
		'Pat'
	);
const lessonsOf = async () =>
	((await getDocument(db, course.id))?.meta as typeof META).lessons as CourseLesson[];
/** Write words into a page the way the guide editor does (a draft). */
async function write(id: string, body: string) {
	const p = (await getPageById(db, id))!;
	const r = await saveDraft(db, id, { ...p, body }, 'Pat', p.updatedAt);
	if (!r.ok) throw new Error(r.reason);
}

beforeEach(async () => {
	db = memoryD1();
	await createPage(db, { title: 'One', slug: 'sound/one', area: 'sound', body: 'Words.' }, 'Pat');
	const r = await createDocument(
		db,
		{ kind: 'course', slug: 'desk', title: 'Desk', meta: META },
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	course = r.doc;
});

describe('startLesson', () => {
	it('makes an unpublished page and puts the lesson last in the working copy', async () => {
		const r = await start('Turn the desk on');
		expect(r.ok).toBe(true);
		const page = await getPageById(db, r.ok ? r.page : '');
		expect(page).toMatchObject({
			title: 'Turn the desk on',
			slug: 'learn/desk/turn-the-desk-on',
			area: 'course',
			neverPublished: true
		});
		expect((await lessonsOf()).map((l) => l.id)).toEqual(['one', 'turn-the-desk-on']);
		// A volunteer cannot open it yet.
		expect(await getPageBySlug(db, 'learn/desk/turn-the-desk-on')).toBeNull();
	});

	it('makes nothing when the course cannot be kept', async () => {
		const before = (await listPages(db, { includeUnpublished: true })).length;
		expect(await start('  ')).toMatchObject({ ok: false, status: 400 });
		expect(await start('New', { expectedUpdatedAt: 'earlier' })).toMatchObject({ status: 409 });
		expect(await start('New', { meta: { ...META, summary: '' } })).toEqual({
			ok: false,
			status: 400,
			message: 'Give the course a one-line summary.'
		});
		expect(await listPages(db, { includeUnpublished: true })).toHaveLength(before);
		expect(await lessonsOf()).toHaveLength(1);
	});

	it('never gives a new lesson the id of one that was taken out', async () => {
		await start('The booth');
		// Taken out again: the course is as it was, the page is still there.
		course = (await getDocument(db, course.id))!;
		await start('The booth');
		expect((await lessonsOf()).map((l) => l.id)).toEqual(['one', 'the-booth-2']);
	});
});

describe('publishing a course', () => {
	const lesson = (id: string, guide: string): CourseLesson => ({
		id,
		guide,
		minutes: 5,
		links: []
	});

	it('says which lesson cannot go out yet, by name', async () => {
		const r = await start('Turn the desk on');
		const own = lesson('turn-the-desk-on', 'learn/desk/turn-the-desk-on');
		const says = async (l: CourseLesson[]) => {
			const out = await lessonsToPublish(db, 'desk', l);
			return out.ok ? 'fine' : out.message;
		};
		expect(await says([lesson('one', 'sound/one'), own])).toBe(
			'"Turn the desk on" has no words yet. Write it, or take it out, then publish the course.'
		);
		expect(await says([lesson('gone', 'sound/gone')])).toMatch(/^Lesson 1 has no page to read/);
		await createPage(
			db,
			{ title: 'Two', slug: 'sound/two', area: 'sound', body: 'Words.' },
			'Pat',
			new Date(),
			{
				draft: true
			}
		);
		expect(await says([lesson('two', 'sound/two')])).toMatch(
			/^"Two" is a guide nobody has published/
		);
		await write(r.ok ? r.page : '', 'Press the button.');
		expect(await says([lesson('one', 'sound/one'), own])).toBe('fine');
	});

	it('never goes out with no lessons', async () => {
		expect(await lessonsToPublish(db, 'desk', [])).toEqual({
			ok: false,
			message: 'Add a lesson first, then publish the course.'
		});
	});

	it('takes the new lessons with it', async () => {
		const r = await start('Turn the desk on');
		await write(r.ok ? r.page : '', 'Press the button.');
		const out = await lessonsToPublish(db, 'desk', await lessonsOf());
		expect(out.ok && out.drafts.map((d) => d.title)).toEqual(['Turn the desk on']);
		expect(await publishLessons(db, out.ok ? out.drafts : [], 'Desk', 'Pat')).toBeNull();
		await publish(db, course.id, 'Pat');
		expect((await getPageBySlug(db, 'learn/desk/turn-the-desk-on'))?.body).toBe(
			'Press the button.'
		);
		// Nothing is left to take the next time.
		expect(await lessonsToPublish(db, 'desk', await lessonsOf())).toEqual({ ok: true, drafts: [] });
	});
});

describe('lessonGuides', () => {
	it('says where each page stands', async () => {
		await start('Turn the desk on');
		const one = (await getPageBySlug(db, 'sound/one'))!;
		await saveDraft(db, one.id, { title: 'One', body: 'Other words.' }, 'Pat', one.updatedAt);
		const r = await createPage(db, { title: 'Two', slug: 'sound/two', body: 'Words.' }, 'Pat');
		expect(r.ok).toBe(true);
		expect((await lessonGuides(db)).map((g) => [g.slug, g.stand]).sort()).toEqual([
			['learn/desk/turn-the-desk-on', 'empty'],
			['sound/one', 'changes'],
			['sound/two', 'live']
		]);
	});
});
