// Field cards: edit the Photo or Video card's working copy, Save, Publish, bring an old version
// back (docs/REFERENCE.md "Field cards"). `?job=photo|video` picks the card. Layout guards do not cover form
// actions, so the load and every action check 'fieldcards.edit'. Archive, never delete: lines are
// archived inside the card; no route deletes a document.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	archiveFieldCard,
	fieldCardEditorCard,
	getFieldCardDoc,
	publishFieldCard,
	restoreFieldCard,
	saveFieldCard,
	unarchiveFieldCard
} from '#lib/server/field-cards.js';
import {
	FIELD_CARD_TITLES,
	defaultFieldCard,
	isFieldCardJob,
	readFieldCard,
	validateFieldCard,
	type FieldCardJob
} from '#lib/field-cards.js';
import type { Actions, PageServerLoad } from './$types';

const jobOf = (url: URL): FieldCardJob => {
	const j = url.searchParams.get('job');
	return isFieldCardJob(j) ? j : 'photo';
};

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'fieldcards.edit', url);
	const job = jobOf(url);
	const doc = await getFieldCardDoc(env.DB, job);
	return {
		job,
		title: FIELD_CARD_TITLES[job],
		card: fieldCardEditorCard(job, doc),
		builtIn: defaultFieldCard(job),
		live: (doc?.published && readFieldCard(job, doc.published.meta)) || null,
		doc: doc
			? {
					status: doc.status,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					hasChanges: doc.hasChanges,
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

const text = (f: FormData, k: string) => String(f.get(k) ?? '');
const noteOf = (f: FormData) =>
	text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
const NO_NOTE = 'Say in a few words what you changed.';
const STALE =
	'Someone changed this card while you were editing. Your changes are kept below. Reload to see theirs, then try again.';

function parse(f: FormData): unknown {
	try {
		return JSON.parse(text(f, 'card'));
	} catch {
		return null;
	}
}

/** Checks and saves what the form sent; a refusal is returned as a `fail`. */
async function checkAndSave(f: FormData, job: FieldCardJob, rota: string) {
	const note = noteOf(f);
	const checked = validateFieldCard(job, parse(f));
	if (!checked.ok)
		return { failed: fail(400, { message: checked.message, problems: checked.problems }) };
	if (!note) return { failed: fail(400, { message: NO_NOTE, noteProblem: true }) };
	const r = await saveFieldCard(
		env.DB,
		checked.card,
		note,
		rota,
		text(f, 'baseUpdatedAt') || undefined
	);
	if (!r.ok) {
		if (r.problem === 'conflict') return { failed: fail(409, { stale: true, message: STALE }) };
		return { failed: fail(400, { message: DOC_PROBLEM_WORDS[r.problem] }) };
	}
	return { saved: r.doc, note };
}

export const actions: Actions = {
	/** Save the working copy; readers still see the last published card. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'fieldcards.edit', url);
		const r = await checkAndSave(await request.formData(), jobOf(url), rota);
		if (r.failed) return r.failed;
		return { message: 'Saved. It goes live when you publish.', updatedAt: r.saved.updatedAt };
	},

	/** Save, then make it live: what people see changes at once. */
	publish: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'fieldcards.edit', url);
		const job = jobOf(url);
		const r = await checkAndSave(await request.formData(), job, rota);
		if (r.failed) return r.failed;
		const p = await publishFieldCard(env.DB, job, rota, r.note);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem] });
		return { message: 'Published. People see it now.', updatedAt: p.doc.updatedAt };
	},

	/** Bring an old version back into the working copy; it goes live only when published. */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'fieldcards.edit', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreFieldCard(env.DB, jobOf(url), id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the draft. Publish it to make it live.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Back to the built-in card: hides the document, keeps every version. */
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'fieldcards.edit', url);
		const r = await archiveFieldCard(env.DB, jobOf(url), rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The hub uses the built-in card again.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an archived card back. */
	unarchive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'fieldcards.edit', url);
		const r = await unarchiveFieldCard(env.DB, jobOf(url), rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Your card is back.', updatedAt: r.doc.updatedAt };
	}
};
