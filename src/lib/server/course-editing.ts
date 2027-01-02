// The course editor's lessons (/admin/courses/<slug>, docs/DESIGN.md "Course editor"). A lesson's
// words are a guide page, and a new lesson has its own at `learn/<course>/<lesson>`. So a leader
// names a lesson and writes it in one go: `startLesson` makes the page as a draft and puts the
// lesson in the course's working copy. `lessonGuides` says where every page stands, and the two
// publish steps send new lessons out with the course, so nobody meets "The text for this lesson is
// missing".
import { lessonIdFrom, pageOf, type LessonGuide } from '#lib/course-lessons.js';
import {
	COURSE_PROBLEM_WORDS,
	cleanCourseMeta,
	lessonSlug,
	type CourseLesson
} from '#lib/courses.js';
import { DOC_PROBLEM_WORDS, saveDraft, type Doc } from './documents.js';
import { archivePage, createPage, getPageById, listPages, publishPage } from './wiki.js';

export const COURSE_CONFLICT =
	'Someone else saved this course while you were editing. Reload the page to see their changes, then make yours again.';

/** Every guide page and where it stands, drafts included; one never published and empty says so. */
export async function lessonGuides(db: D1Database): Promise<LessonGuide[]> {
	const [pages, bare] = await Promise.all([
		listPages(db, { includeUnpublished: true }),
		db
			.prepare(
				`SELECT slug FROM wiki_pages WHERE unpublished = 1 AND archived_at IS NULL AND TRIM(body, ?1) = ''`
			)
			.bind(' \t\r\n')
			.all<{ slug: string }>()
	]);
	const empty = new Set(bare.results.map((r) => r.slug));
	return pages.map((p) => ({
		id: p.id,
		slug: p.slug,
		title: p.title,
		area: p.area,
		stand: p.neverPublished
			? empty.has(p.slug)
				? 'empty'
				: 'draft'
			: p.hasDraft
				? 'changes'
				: 'live'
	}));
}

type Refused = { ok: false; status: 400 | 409; message: string };
const no = (status: 400 | 409, message: string): Refused => ({ ok: false, status, message });

/**
 * Name a lesson and get its page to write: the page is made as a draft, the lesson goes at the end
 * of the course, and the course as it stands on screen is kept as its working copy. Nothing is made
 * when the course cannot be kept (somebody else saved it, something in it is not right yet).
 */
export async function startLesson(
	db: D1Database,
	course: Pick<Doc, 'id' | 'slug' | 'updatedAt'>,
	input: { title: string; meta: unknown; expectedUpdatedAt: string; lesson: string },
	by: string,
	now = new Date()
): Promise<{ ok: true; page: string } | Refused> {
	const words = input.lesson.replace(/\s+/g, ' ').trim();
	if (!words) return no(400, 'Say what the lesson is about first.');
	if (!input.title.trim()) return no(400, 'Give the course a title first.');
	if (input.expectedUpdatedAt !== course.updatedAt) return no(409, COURSE_CONFLICT);

	const raw = (input.meta ?? {}) as Record<string, unknown>;
	const lessons = (Array.isArray(raw.lessons) ? raw.lessons : []) as { id?: unknown }[];
	// An id names one lesson for good, so one whose page is still there is never used again, though
	// the lesson was taken out: the ticks people have for it would count for the new one.
	const at = lessonSlug(course.slug, '');
	const { results } = await db
		.prepare(`SELECT slug FROM wiki_pages WHERE slug LIKE ?1`)
		.bind(`${at}%`)
		.all<{ slug: string }>();
	const id = lessonIdFrom(
		words,
		new Set([...lessons.map((l) => String(l?.id)), ...results.map((r) => r.slug.slice(at.length))])
	);
	const guide = lessonSlug(course.slug, id);
	const meta = cleanCourseMeta({
		...raw,
		lessons: [...lessons, { id, guide, minutes: 5, links: [] }]
	});
	if (!meta.ok) return no(400, COURSE_PROBLEM_WORDS[meta.problem]);

	const made = await createPage(db, { title: words, slug: guide, area: 'course' }, by, now, {
		draft: true
	});
	if (!made.ok)
		return no(
			400,
			(made.reason === 'invalid' && Object.values(made.errors)[0]) ||
				'That lesson could not be started. Please try again.'
		);
	const saved = await saveDraft(
		db,
		course.id,
		{
			title: input.title,
			meta: meta.meta as unknown as Record<string, unknown>,
			expectedUpdatedAt: course.updatedAt,
			note: `Started the lesson "${words}"`.slice(0, 200)
		},
		by,
		now
	);
	if (saved.ok) return { ok: true, page: made.page.id };
	// Nothing points at the page now: into the archive with it, where nobody meets it.
	await archivePage(db, made.page.id, by, now);
	return saved.problem === 'conflict'
		? no(409, COURSE_CONFLICT)
		: no(400, DOC_PROBLEM_WORDS[saved.problem]);
}

/** The lessons that go out with the course for the first time, or the one that cannot yet, by name. */
export async function lessonsToPublish(
	db: D1Database,
	course: string,
	lessons: readonly CourseLesson[]
): Promise<{ ok: true; drafts: LessonGuide[] } | { ok: false; message: string }> {
	if (!lessons.length)
		return { ok: false, message: 'Add a lesson first, then publish the course.' };
	const guides = await lessonGuides(db);
	const drafts: LessonGuide[] = [];
	for (const [i, l] of lessons.entries()) {
		const g = pageOf(guides, course, l);
		const wrong = !g
			? `Lesson ${i + 1} has no page to read any more. Pick another guide for it, or take it out`
			: g.stand === 'empty'
				? `"${g.title}" has no words yet. Write it, or take it out`
				: // A guide of the team's own is for everybody, so it is published by itself, on purpose.
					g.stand === 'draft' && g.area !== 'course'
					? `"${g.title}" is a guide nobody has published yet. Publish the guide first, or take it out`
					: '';
		if (wrong) return { ok: false, message: `${wrong}, then publish the course.` };
		if (g?.stand === 'draft' && !drafts.includes(g)) drafts.push(g);
	}
	return { ok: true, drafts };
}

/** Publish those lessons' pages. Null when all of them went out, else why one did not. */
export async function publishLessons(
	db: D1Database,
	drafts: readonly LessonGuide[],
	course: string,
	by: string,
	now = new Date()
): Promise<string | null> {
	for (const d of drafts) {
		const p = await getPageById(db, d.id);
		const note = `Published with the course "${course}"`.slice(0, 200);
		const r = p && (await publishPage(db, p.id, p, by, p.updatedAt, { note, now }));
		if (!r?.ok)
			return `"${d.title}" could not be published just now. Reload the page and try again.`;
	}
	return null;
}
