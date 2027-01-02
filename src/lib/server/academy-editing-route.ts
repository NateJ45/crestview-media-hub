// Academy editing: one leaders' page, /admin/wiki, for guides, courses, learning paths, checklists,
// documents, training links and the questions waiting for a check (step 11, part 3). Each kind is
// the old list page it came from and asks that page's own capability, which is the one thing that
// decides whether the kind is in the page data at all (left out here, never hidden on screen):
//   guides `worship.guides` (a worship leader only the `worship` area, as before)
//   courses, paths, training links `training.edit`
//   checklists `checklists.edit`        documents `library.manage`
//   questions to check `courses.review` (a worship leader only worship courses)
// The page opens for anyone with at least one. Layout loads do not guard form actions, so every
// action asks again. Names: the guides keep `move`, `archive` and `restore` (that address is theirs);
// the other kinds take distinct names on this page. The old addresses (`/admin/courses`, `/review`,
// `/admin/paths`, `/admin/checklists`, `/admin/wiki/library`, `/admin/content/links`) forward here
// and keep exporting their own old action names from this module, because a tab left open on the old
// build still posts to them.
import { env } from 'cloudflare:workers';
import { error, fail, redirect, type RequestEvent, type ServerLoadEvent } from '@sveltejs/kit';
import {
	ACADEMY_KINDS,
	academyParts,
	type AcademyKind,
	type AcademyParts
} from '#lib/academy-editing.js';
import { allQuestions } from '#lib/courses.js';
import { audit } from '#lib/server/db.js';
import {
	COURSE_KIND,
	courseDoc,
	courseDocs,
	requestChange,
	reviewMeta,
	tickChecked
} from '#lib/server/courses.js';
import {
	DOC_PROBLEM_WORDS,
	createDocument,
	getBySlug,
	isSlug,
	unarchive
} from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import { setLibraryArchived } from '#lib/server/library.js';
import { answerFlags } from '#lib/server/library-flags.js';
import { streamed } from '#lib/server/stream.js';
import { archivePage, buildTree, listPages, movePage, restorePage } from '#lib/server/wiki.js';
import { flattenTree, placeToPosition } from '#lib/wiki/tree-edit.js';
import { canEditGuideIn, canTouchSubtree } from '#lib/worship-access.js';
import {
	coursesFrom,
	mayReview,
	questionCount,
	questionsFrom,
	readChecklists,
	readDocuments,
	readGuides,
	readLinks,
	readPaths,
	type QuestionsData
} from './academy-editing-read.js';

export { ACADEMY_KINDS, academyParts, type AcademyKind, type AcademyParts };

type LoadEvent = Pick<ServerLoadEvent, 'locals' | 'url'> &
	Partial<Pick<ServerLoadEvent, 'depends'>>;

/**
 * The page's load. Top-level `rows`, `archived` and `limited` are the guides list exactly as before
 * (present only with `worship.guides`); every other kind is new and present only with its own
 * capability. The questions are a count here and the detail streams (it is read on its own view).
 */
export async function academyLoad({ locals, url, depends }: LoadEvent) {
	const parts = academyParts(locals.roles);
	// Nothing at all: the same refusal the old guides page gave.
	if (!ACADEMY_KINDS.some((k) => parts[k])) requireCan(locals, 'worship.guides', url);
	depends?.('rota:data'); // checklists followed the rota data on their old page
	const roles = locals.roles;
	const needCourses = parts.courses || parts.questions;
	// Every kind starts together (docs/PERFORMANCE.md "Leaders area"); each only for who may have it.
	const [guides, docs, paths, checklists, documents, links] = await Promise.all([
		parts.guides ? readGuides(roles) : null,
		needCourses ? courseDocs(env.DB, true) : null,
		parts.paths ? readPaths() : null,
		parts.checklists ? readChecklists() : null,
		parts.documents ? readDocuments() : null,
		parts.links ? readLinks() : null
	]);
	const waiting = docs && parts.questions ? questionCount(docs, roles) : null;
	return {
		parts,
		...(guides ?? {}),
		...(docs && parts.courses ? { courses: coursesFrom(docs) } : {}),
		...(paths ?? {}),
		...(checklists ?? {}),
		...(documents ? { documents } : {}),
		...(links ?? {}),
		...(docs && waiting
			? {
					questions: {
						total: waiting.total,
						inCourses: waiting.courses,
						detail: streamed<QuestionsData | null>(async () => questionsFrom(docs, roles), null)
					}
				}
			: {})
	};
}

// ---- The old pages' own loads, one per kind (the specs and any old build read these) ----

export async function guidesLoad({ locals, url }: LoadEvent) {
	requireCan(locals, 'worship.guides', url);
	return readGuides(locals.roles);
}
export async function coursesLoad({ locals, url }: LoadEvent) {
	requireCan(locals, 'training.edit', url);
	return coursesFrom(await courseDocs(env.DB, true));
}
export async function reviewLoad({ locals, url }: LoadEvent) {
	requireCan(locals, 'courses.review', url);
	return questionsFrom(await courseDocs(env.DB), locals.roles);
}
export async function pathsLoad({ locals, url }: LoadEvent) {
	requireCan(locals, 'training.edit', url);
	return readPaths();
}
export async function checklistsLoad({ locals, url, depends }: LoadEvent) {
	requireCan(locals, 'checklists.edit', url);
	depends?.('rota:data');
	return readChecklists();
}
export async function documentsLoad({ locals, url }: LoadEvent) {
	requireCan(locals, 'library.manage', url);
	return readDocuments();
}
export async function linksLoad({ locals, url }: LoadEvent) {
	requireCan(locals, 'training.edit', url);
	return readLinks();
}

// ---- Actions ----

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const guides = (n: number) => `${n} ${n === 1 ? 'guide' : 'guides'}`;
const OUTSIDE = 'You can change the Band and booth guides only.';

/** Guides: move, archive and bring back. A worship leader changes the `worship` area only. */
export const guideActions = {
	move: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const form = await request.formData();
		const id = text(form, 'id');
		const parentId = text(form, 'parent') || null;
		const place = text(form, 'place');
		const pages = await listPages(env.DB, { includeUnpublished: true });
		const page = pages.find((p) => p.id === id);
		if (!page) return fail(404, { message: 'That guide is not there any more. Reload the page.' });
		// The guide, what is under it, and the page it goes under must all be in an area they may edit.
		const parent = parentId ? pages.find((p) => p.id === parentId) : null;
		if (
			!canTouchSubtree(locals.roles, pages, id) ||
			(parent && !canEditGuideIn(locals.roles, parent.area))
		)
			error(403, OUTSIDE);
		const r = await movePage(
			env.DB,
			id,
			parentId,
			placeToPosition(pages, id, parentId, place),
			rota
		);
		if (!r.ok) {
			const words = {
				'not-found': 'That guide is not there any more. Reload the page.',
				'no-parent': 'The guide you picked to put it under is not there any more.',
				cycle: 'A guide cannot go under itself or under one of its own pages.'
			}[r.reason];
			return fail(400, { message: words });
		}
		const where = parentId
			? `under "${pages.find((p) => p.id === parentId)?.title}"`
			: 'at the top level';
		return { ok: true, message: `Moved "${page.title}" ${where}.` };
	},

	archive: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const id = text(await request.formData(), 'id');
		const pages = await listPages(env.DB, { includeUnpublished: true });
		const rows = flattenTree(buildTree(pages));
		const row = rows.find((r) => r.page.id === id);
		if (!row) return fail(404, { message: 'That guide is not there any more. Reload the page.' });
		if (!canTouchSubtree(locals.roles, pages, id)) error(403, OUTSIDE);
		if (!(await archivePage(env.DB, id, rota)))
			return fail(404, { message: 'That guide is not there any more. Reload the page.' });
		const extra = row.below ? `, with ${guides(row.below)} under it` : '';
		return {
			ok: true,
			message: `Archived "${row.page.title}"${extra}. You can bring it back from the Archived view.`
		};
	},

	restore: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'worship.guides', url);
		const id = text(await request.formData(), 'id');
		const gone = await listPages(env.DB, { archived: true });
		const archived = gone.find((p) => p.id === id);
		if (archived && !canTouchSubtree(locals.roles, gone, id)) error(403, OUTSIDE);
		if (!archived || !(await restorePage(env.DB, id, rota)))
			return fail(404, { message: 'That guide is not in the archive any more. Reload the page.' });
		return { ok: true, message: `Brought back "${archived.title}".` };
	}
};

const slugFrom = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60)
		.replace(/-+$/g, '');

/** Courses: start one (title, one line, address) and bring an archived one back. Archive, never delete. */
export const courseActions = {
	start: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const f = await request.formData();
		const title = String(f.get('title') ?? '')
			.replace(/\s+/g, ' ')
			.trim();
		const slug = String(f.get('slug') ?? '').trim() || slugFrom(title);
		const summary = String(f.get('summary') ?? '').trim();
		const values = { title, slug };
		if (!title) return fail(400, { message: 'Give the course a short title first.', ...values });
		if (title.length > 120)
			return fail(400, { message: 'Keep the title under 120 letters.', ...values });
		if (summary.length > 300)
			return fail(400, { message: 'Keep the one line about it under 300 letters.', ...values });
		if (slug.includes('/') || !isSlug(slug))
			return fail(400, {
				message: 'The address can use small letters, numbers and dashes only.',
				...values
			});
		if (await getBySlug(env.DB, COURSE_KIND, slug))
			return fail(400, { message: 'A course already has that address.', ...values });
		const r = await createDocument(
			env.DB,
			{
				kind: COURSE_KIND,
				slug,
				title,
				meta: {
					summary,
					job: null,
					level: 'Beginner',
					order: 0,
					lessons: [],
					quiz: { passMark: 85, questions: [] }
				}
			},
			rota
		);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], ...values });
		redirect(303, `/admin/courses/${r.doc.slug}`);
	},
	unarchive: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'training.edit', url);
		const slug = String((await request.formData()).get('slug') ?? '');
		const doc = await getBySlug(env.DB, COURSE_KIND, slug);
		if (!doc) return fail(404, { message: 'There is no course at that address.' });
		const r = await unarchive(env.DB, doc.id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: `Brought back: ${doc.title}.` };
	}
};

/** Questions to check: a tick is a saved change with history (tickChecked); nothing is deleted. */
export const reviewActions = {
	check: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'courses.review', url);
		const f = await request.formData();
		const slug = String(f.get('slug') ?? '');
		const doc = await courseDoc(env.DB, slug);
		const meta = doc && doc.status !== 'archived' ? reviewMeta(doc) : null;
		if (!doc || !meta || !mayReview(locals.roles, meta))
			return fail(404, { message: 'There is no course at that address.' });
		const ids =
			f.get('all') === '1'
				? allQuestions(meta)
						.filter((p) => !p.question.checked)
						.map((p) => p.question.id)
				: f.getAll('id').map(String);
		const r = await tickChecked(env.DB, slug, ids, rota, doc.updatedAt);
		if (!r.ok) return fail(r.status, { message: r.message });
		return { ok: true, message: r.message };
	},
	/** "Needs a change": a short note for the course's author; the question stays unchecked. */
	change: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'courses.review', url);
		const f = await request.formData();
		const slug = String(f.get('slug') ?? '');
		const id = String(f.get('id') ?? '');
		const doc = await courseDoc(env.DB, slug);
		const meta = doc && doc.status !== 'archived' ? reviewMeta(doc) : null;
		if (!doc || !meta || !mayReview(locals.roles, meta))
			return fail(404, { message: 'There is no course at that address.' });
		const r = await requestChange(
			env.DB,
			slug,
			id,
			String(f.get('note') ?? ''),
			rota,
			doc.updatedAt
		);
		if (!r.ok) return fail(r.status, { message: r.message });
		// The note's words are never audited.
		await audit(env.DB, rota, 'course.change-requested', { course: slug, question: id });
		return { ok: true, message: r.message };
	}
};

/** Documents: "still right" answers a flag; bring an archived one back. Archive, never delete. */
export const documentActions = {
	// "It is still right": answers every open flag on the document and stamps its Checked date.
	stillRight: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		const n = await answerFlags(env.DB, id, rota);
		return n
			? { message: 'Marked as checked.' }
			: fail(404, { message: 'Nobody had flagged that one.' });
	},
	unarchive: async ({ request, locals, url }: RequestEvent) => {
		const { rota } = requireCan(locals, 'library.manage', url);
		const id = String((await request.formData()).get('id') ?? '');
		return (await setLibraryArchived(env.DB, rota, id, false))
			? { message: 'Back in the library.' }
			: fail(404, { message: 'That document is not in the archive any more.' });
	}
};

/** What /admin/wiki posts to: the guides' own names, the other kinds under distinct ones. */
export const academyActions = {
	...guideActions,
	startCourse: courseActions.start,
	unarchiveCourse: courseActions.unarchive,
	checkQuestions: reviewActions.check,
	changeQuestion: reviewActions.change,
	stillRightDocument: documentActions.stillRight,
	unarchiveDocument: documentActions.unarchive
};
