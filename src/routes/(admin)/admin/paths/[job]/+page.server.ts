// One job's learning path: the intro (shared editor) and its ordered steps, saved as a draft,
// published for volunteers, with history and restore. Every load and action re-checks. A path that
// opens a guide or a course nobody can read yet does not go live (#lib/path-edit.ts).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { TRAINING_INFO } from '#lib/admin-info.js';
import { guidesFor } from '#lib/content/learn.js';
import { getTrainingLinks } from '#lib/server/training-links.js';
import { pathBlocked, type PathCourse } from '#lib/path-edit.js';
import { lessonGuides } from '#lib/server/course-editing.js';
import { requireCan } from '#lib/server/guards.js';
import { courseDocs } from '#lib/server/courses.js';
import { canEditGuideIn } from '#lib/worship-access.js';
import {
	DOC_PROBLEM_WORDS,
	listRevisions,
	publish,
	restore,
	saveDraft
} from '#lib/server/documents.js';
import {
	STEPS_PROBLEM_WORDS,
	cleanSteps,
	docSteps,
	isTrainingJob,
	pathDoc
} from '#lib/server/training-paths.js';
import type { Actions, PageServerLoad } from './$types';

const LEARN_JOB = {
	camera: 'cam',
	sound: 'sound',
	pro: 'pp',
	stream: 'stream',
	photo: 'photo',
	video: 'video'
} as const;

/** Every course, and whether anybody can take it yet. */
const coursesFor = async (): Promise<PathCourse[]> =>
	(await courseDocs(env.DB)).map((d) => ({
		slug: d.slug,
		title: d.published?.title ?? d.title,
		live: !!d.published && d.status !== 'archived'
	}));

export const load: PageServerLoad = async ({ locals, url, params }) => {
	const { rota } = requireCan(locals, 'training.edit', url);
	if (!isTrainingJob(params.job)) error(404, 'There is no learning path for that job.');
	const job = params.job;
	const docP = pathDoc(env.DB, job, rota);
	const [doc, guides, links, revisions, courses] = await Promise.all([
		docP,
		lessonGuides(env.DB),
		getTrainingLinks(env.DB),
		docP.then((d) => listRevisions(env.DB, d.id)),
		coursesFor()
	]);
	const videoGuides = links.guides;
	return {
		job,
		label: TRAINING_INFO[job].job,
		tone: TRAINING_INFO[job].tone,
		doc: {
			id: doc.id,
			title: doc.title,
			body: doc.body,
			steps: docSteps(doc),
			status: doc.status,
			hasChanges: doc.hasChanges,
			updatedAt: doc.updatedAt,
			updatedBy: doc.updatedBy,
			publishedAt: doc.published?.at ?? null,
			publishedBy: doc.published?.by ?? null
		},
		guides,
		/** The guides whose words this person may change, by their ids. */
		mayEdit: guides.filter((g) => canEditGuideIn(locals.roles, g.area)).map((g) => g.id),
		courses,
		videos: [...guidesFor(LEARN_JOB[job], videoGuides), ...guidesFor('general', videoGuides)].map(
			(g) => ({
				href: g.href,
				title: g.title
			})
		),
		revisions: revisions
			.slice()
			.reverse()
			.slice(0, 20)
			.map((r) => ({ id: r.id, action: r.action, note: r.note, by: r.editedBy, at: r.editedAt }))
	};
};

async function docFor(locals: App.Locals, url: URL, job: string) {
	const who = requireCan(locals, 'training.edit', url);
	if (!isTrainingJob(job)) error(404, 'There is no learning path for that job.');
	return { who, doc: await pathDoc(env.DB, job, who.rota) };
}

export const actions: Actions = {
	save: async ({ locals, url, params, request }) => {
		const { who, doc } = await docFor(locals, url, params.job);
		const f = await request.formData();
		let raw: unknown;
		try {
			raw = JSON.parse(String(f.get('steps') ?? '[]'));
		} catch {
			raw = null;
		}
		const steps = cleanSteps(raw);
		if (!steps.ok) return fail(400, { message: STEPS_PROBLEM_WORDS[steps.problem] });
		const r = await saveDraft(
			env.DB,
			doc.id,
			{
				title: String(f.get('title') ?? ''),
				body: String(f.get('body') ?? ''),
				meta: { steps: steps.steps },
				note: String(f.get('note') ?? '').slice(0, 200),
				expectedUpdatedAt: String(f.get('updatedAt') ?? '') || undefined
			},
			who.rota
		);
		if (!r.ok)
			return fail(r.problem === 'conflict' ? 409 : 400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: 'Saved. Volunteers see it once you publish.' };
	},
	publish: async ({ locals, url, params }) => {
		const { who, doc } = await docFor(locals, url, params.job);
		const [guides, courses] = await Promise.all([lessonGuides(env.DB), coursesFor()]);
		const blocked = pathBlocked(docSteps(doc), guides, courses);
		if (blocked) return fail(400, { message: blocked });
		const r = await publish(env.DB, doc.id, who.rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: 'Published. Volunteers see this path now.' };
	},
	restore: async ({ locals, url, params, request }) => {
		const { who, doc } = await docFor(locals, url, params.job);
		const id = Number((await request.formData()).get('revision'));
		const r = await restore(env.DB, doc.id, id, who.rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { ok: true, message: 'Brought back as the working copy. Publish it to make it live.' };
	}
};
