// The reads behind Academy editing (/admin/wiki): one reader per kind, each the load of the old
// list page it came from (guides, courses, learning paths, checklists, documents, training links,
// questions to check). A reader checks nothing: the caller asks the kind's own capability first
// (academy-editing-route.ts), so a kind the person may not open is never read at all. No reader
// runs a query per item.
import { env } from 'cloudflare:workers';
import { TRAINING_INFO, TRAINING_JOBS } from '#lib/admin-info.js';
import { can } from '#lib/capabilities.js';
import { CHECKLIST_KIND, checklistSlots, checklistSlug, parseChecklist } from '#lib/checklists.js';
import {
	allQuestions,
	cleanCourseMeta,
	liveReview,
	uncheckedQuestions,
	type CourseMeta,
	type QuizQuestion
} from '#lib/courses.js';
import { LINK_LISTS } from '#lib/training-links.js';
import { flattenTree } from '#lib/wiki/tree-edit.js';
import { canEditGuideIn, guidesLimitedToWorship } from '#lib/worship-access.js';
import { courseVisibleTo, reviewMeta } from '#lib/server/courses.js';
import { getBySlug, listDocuments, type Doc } from '#lib/server/documents.js';
import { listLibrary } from '#lib/server/library.js';
import { openFlags } from '#lib/server/library-flags.js';
import { getLinksDoc } from '#lib/server/training-links.js';
import { PATH_KIND, docSteps, livePath } from '#lib/server/training-paths.js';
import { buildTree, listPages } from '#lib/server/wiki.js';

type Roles = App.Locals['roles'];

/** Guides: the tree and the archived list. A worship leader gets the `worship` area only. */
export async function readGuides(roles: Roles) {
	const [live, archived] = await Promise.all([
		listPages(env.DB, { includeUnpublished: true }),
		listPages(env.DB, { archived: true })
	]);
	const mine = (p: { area: string }) => canEditGuideIn(roles, p.area);
	return {
		rows: flattenTree(buildTree(live.filter(mine))),
		archived: archived
			.filter(mine)
			.sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? '')),
		limited: guidesLimitedToWorship(roles)
	};
}

/** Courses: each with where it stands for learners, plus the archived ones apart. */
export function coursesFrom(docs: Doc[]) {
	const items = docs.map((d) => {
		const m = cleanCourseMeta(d.meta);
		const rm = reviewMeta(d);
		return {
			slug: d.slug,
			title: d.title,
			state:
				d.status === 'archived'
					? ('archived' as const)
					: d.status === 'draft'
						? ('draft' as const)
						: d.hasChanges
							? ('changes' as const)
							: ('live' as const),
			lessons: m.ok ? m.meta.lessons.length : 0,
			questions: m.ok ? m.meta.quiz.questions.length : 0,
			/** Questions (exam and lesson checks) no person has checked yet. */
			waiting: rm ? uncheckedQuestions(rm).length : 0,
			editedBy: d.updatedBy,
			editedAt: d.updatedAt
		};
	});
	// Questions no person has checked yet, across the live courses (archived ones skipped).
	const waiting = docs
		.filter((d) => d.status !== 'archived')
		.reduce((n, d) => {
			const meta = reviewMeta(d);
			return n + (meta ? uncheckedQuestions(meta).length : 0);
		}, 0);
	return {
		waiting,
		items: items.filter((i) => i.state !== 'archived'),
		archived: items.filter((i) => i.state === 'archived')
	};
}

/** Who may check this course: training editors any, worship leaders worship-team ones only. */
export function mayReview(roles: Roles, meta: CourseMeta): boolean {
	return (
		can(roles, 'training.edit') || (courseVisibleTo(roles, { meta }) && meta.team === 'worship')
	);
}

const answerLines = (q: QuizQuestion) =>
	q.choices.map((text, i) => ({
		text,
		right:
			q.type === 'order'
				? true
				: q.type === 'many'
					? Array.isArray(q.answer) && q.answer.includes(i)
					: q.answer === i
	}));

/** How many questions wait for a check in the courses this person may check (no detail). */
export function questionCount(docs: Doc[], roles: Roles): { total: number; courses: number } {
	let total = 0;
	let courses = 0;
	for (const d of docs) {
		if (d.status === 'archived') continue;
		const meta = reviewMeta(d);
		if (!meta || !mayReview(roles, meta)) continue;
		const n = uncheckedQuestions(meta).length;
		total += n;
		if (n > 0) courses++;
	}
	return { total, courses };
}

/** Questions to check: each course with questions waiting, the right answers laid out. */
export function questionsFrom(docs: Doc[], roles: Roles) {
	const courses = [];
	for (const d of docs) {
		if (d.status === 'archived') continue;
		const meta = reviewMeta(d);
		if (!meta || !mayReview(roles, meta)) continue;
		const lessonNo = new Map(meta.lessons.map((l, i) => [l.id, i + 1]));
		const groups = new Map<
			string,
			{
				where: string;
				label: string;
				questions: {
					id: string;
					type: string;
					prompt: string;
					lines: { text: string; right: boolean }[];
					why: string;
					/** A "Needs a change" note already sent to the author (first name and note). */
					sent: { note: string; by: string } | null;
				}[];
			}
		>();
		let unchecked = 0;
		for (const p of allQuestions(meta)) {
			if (p.question.checked) continue;
			unchecked++;
			const g = groups.get(p.where) ?? {
				where: p.where,
				label: p.where === 'quiz' ? 'Final exam' : `Lesson ${lessonNo.get(p.where)} check`,
				questions: []
			};
			g.questions.push({
				id: p.question.id,
				type: p.question.type,
				prompt: p.question.prompt,
				lines: answerLines(p.question),
				why: p.question.why,
				sent: (() => {
					const r = liveReview(p.question);
					return r ? { note: r.note, by: r.by } : null;
				})()
			});
			groups.set(p.where, g);
		}
		courses.push({
			slug: d.slug,
			title: d.title,
			unchecked,
			groups: [...groups.values()],
			canEdit: can(roles, 'training.edit')
		});
	}
	const waiting = courses.filter((c) => c.unchecked > 0);
	return {
		courses: waiting,
		total: waiting.reduce((n, c) => n + c.unchecked, 0)
	};
}
export type QuestionsData = ReturnType<typeof questionsFrom>;

/** The four learning paths, one per job, with whether each is published yet. */
export async function readPaths() {
	const paths = await Promise.all(
		TRAINING_JOBS.map(async (job) => {
			const [doc, live] = await Promise.all([
				getBySlug(env.DB, PATH_KIND, job),
				livePath(env.DB, job)
			]);
			return {
				job,
				label: TRAINING_INFO[job].job,
				tone: TRAINING_INFO[job].tone,
				title: doc?.title ?? live.title,
				steps: doc ? docSteps(doc).length : live.steps.length,
				status: doc?.status ?? null,
				hasChanges: doc?.hasChanges ?? false,
				updatedBy: doc?.updatedBy ?? null,
				updatedAt: doc?.updatedAt ?? null
			};
		})
	);
	return { paths };
}

/** Checklists: one per service and job that is a document. */
export async function readChecklists() {
	const docs = await listDocuments(env.DB, CHECKLIST_KIND);
	const slots = checklistSlots().flatMap((s) => {
		const slug = checklistSlug(s.service, s.role);
		const d = docs.find((x) => x.slug === slug);
		if (!d) return [];
		const body = d.published?.body ?? d.body;
		return [
			{
				...s,
				slug,
				state:
					d.status === 'draft'
						? ('draft' as const)
						: d.hasChanges
							? ('changes' as const)
							: ('live' as const),
				steps: parseChecklist(body).steps.map((x) => x.text),
				minutes: typeof d.meta.minutes === 'number' ? d.meta.minutes : null,
				editedBy: d.updatedBy ?? null,
				editedAt: d.updatedAt ?? null,
				publishedBy: d.published?.by ?? null,
				publishedAt: d.published?.at ?? null
			}
		];
	});
	return { slots };
}

/** Documents: every one, what a volunteer flagged as out of date, and the archive. */
export async function readDocuments() {
	const [docs, archived] = await Promise.all([
		listLibrary(env.DB, { priv: true }),
		listLibrary(env.DB, { priv: true, archived: true })
	]);
	const titles = new Map(docs.map((d) => [d.id, d.title]));
	// Documents a volunteer flagged as out of date, oldest first.
	const flags = (await openFlags(env.DB)).flatMap((f) => {
		const title = titles.get(f.docId);
		return title ? [{ docId: f.docId, title, count: f.count, notes: f.notes }] : [];
	});
	return { docs, archived, flags };
}

/** Training links: the lists (Learn guides, Creative lessons, Brush up, Churchfront picks). */
export async function readLinks() {
	const lists = await Promise.all(
		LINK_LISTS.map(async (l) => {
			const doc = await getLinksDoc(env.DB, l.key);
			return {
				key: l.key,
				title: l.title,
				hint: l.hint,
				where: l.where,
				live: Boolean(doc?.published),
				unpublished: Boolean(doc && (!doc.published || doc.hasChanges)),
				by: doc?.updatedBy ?? null,
				at: doc?.updatedAt ?? null
			};
		})
	);
	return { lists };
}

export type GuidesData = Awaited<ReturnType<typeof readGuides>>;
export type CoursesData = ReturnType<typeof coursesFrom>;
export type PathsData = Awaited<ReturnType<typeof readPaths>>;
export type ChecklistsData = Awaited<ReturnType<typeof readChecklists>>;
export type DocumentsData = Awaited<ReturnType<typeof readDocuments>>;
export type LinksData = Awaited<ReturnType<typeof readLinks>>;
