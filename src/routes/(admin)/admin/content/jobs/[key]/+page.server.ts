// One job's wording (/admin/content/jobs/sound). Layout guards do not cover form actions, so
// the load and every action check 'pages.edit' again. Saving changes only the working copy;
// the public pages show it once it is published. Archive, never delete: nothing here removes
// a document or a revision.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	JOB_FIELD_INFO,
	defaultJobWording,
	mergeJobWording,
	isJobKey,
	jobName,
	validateJobWording
} from '#lib/job-wording.js';
import {
	archiveJobWording,
	getJobDoc,
	publishJobWording,
	restoreJobWording,
	saveJobWording,
	unarchiveJobWording,
	wordingOfDoc
} from '#lib/server/job-wording.js';
import type { Actions, PageServerLoad } from './$types';

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

function jobOr404(key: string) {
	if (!isJobKey(key)) error(404, 'There is no job with that name.');
	return key;
}

export const load: PageServerLoad = async ({ params, locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	const key = jobOr404(params.key);
	const doc = await getJobDoc(env.DB, key);
	return {
		key,
		name: jobName(key),
		fields: JOB_FIELD_INFO,
		wording: wordingOfDoc(key, doc),
		builtIn: defaultJobWording(key),
		/** What readers see now (the published words over the built-in), or null before a publish. */
		live: doc?.published ? mergeJobWording(key, doc.published.meta) : null,
		doc: doc
			? {
					status: doc.status,
					hasChanges: doc.hasChanges,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null,
		revisions: doc
			? (await listRevisions(env.DB, doc.id)).slice(0, 30).map((r) => ({
					id: r.id,
					action: r.action,
					note: r.note,
					editedBy: r.editedBy,
					editedAt: r.editedAt
				}))
			: []
	};
};

export const actions: Actions = {
	/** Save the working copy; with publish=1, make it live straight after. */
	save: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const key = jobOr404(params.key);
		const f = await request.formData();
		const values = {
			...Object.fromEntries(JOB_FIELD_INFO.map((i) => [i.key, text(f, i.key)])),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const goLive = text(f, 'publish') === '1';
		const checked = validateJobWording(values);
		if (!checked.ok)
			return fail(400, {
				message: 'Some of these need another look. The problems are beside the fields.',
				problems: checked.problems,
				values
			});
		if (!values.note)
			return fail(400, {
				message: 'Say in a few words what you changed.',
				problems: [{ field: 'note', message: 'Say in a few words what you changed.' }],
				values
			});
		const doc = await getJobDoc(env.DB, key);
		const r = await saveJobWording(
			env.DB,
			key,
			checked.wording,
			values.note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message: `${doc?.updatedBy || 'Someone'} changed this while you were writing. Your words are kept below. Copy what you need, then reload.`,
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		if (goLive) {
			const p = await publishJobWording(env.DB, key, rota, values.note);
			if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], values });
			return { message: 'Published. The public site says this now.', updatedAt: p.doc.updatedAt };
		}
		return {
			message: 'Saved as a draft. The public site still shows the published words.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Make the saved working copy live. */
	publish: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const key = jobOr404(params.key);
		const p = await publishJobWording(env.DB, key, rota);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: 'Published. The public site says this now.', updatedAt: p.doc.updatedAt };
	},

	/** Copy an old version into the working copy (live only once published). */
	restore: async ({ params, request, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const key = jobOr404(params.key);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreJobWording(env.DB, key, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back as a draft. Publish it when it looks right.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Back to the built-in words: hides the document, keeps every version. */
	archive: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const key = jobOr404(params.key);
		const r = await archiveJobWording(env.DB, key, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'The public site uses the built-in words again.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Bring an archived job's words back. */
	unarchive: async ({ params, locals, url }) => {
		const { rota } = requireCan(locals, 'pages.edit', url);
		const key = jobOr404(params.key);
		const r = await unarchiveJobWording(env.DB, key, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Your words are back.', updatedAt: r.doc.updatedAt };
	}
};
