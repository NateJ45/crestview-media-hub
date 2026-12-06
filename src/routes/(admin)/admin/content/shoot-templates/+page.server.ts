// Shoot templates: edit the working copy, Save, Publish, bring an old version back. The Post a
// shoot form's "Start from a template" reads the published list (built-in ones until then).
// Layout guards do not cover form actions, so the load and every action check 'shoots.manage'.
// Archive, never delete: no route deletes a document.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	archiveShootTemplates,
	getShootTemplateDoc,
	publishShootTemplates,
	restoreShootTemplates,
	saveShootTemplates,
	shootTemplateEditorItems,
	unarchiveShootTemplates
} from '#lib/server/shoot-templates.js';
import {
	defaultShootTemplates,
	readTemplateItems,
	validateTemplateItems
} from '#lib/shoot-templates.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'shoots.manage', url);
	const doc = await getShootTemplateDoc(env.DB);
	return {
		items: shootTemplateEditorItems(doc),
		doc: doc
			? {
					status: doc.status,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					hasChanges: doc.hasChanges,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null,
		/** True while no list is published: the form offers the built-in templates. */
		builtIn:
			!(doc?.published && readTemplateItems(doc.published.meta)) || doc.status === 'archived',
		revisions: doc
			? (await listRevisions(env.DB, doc.id)).slice(0, 30).map((r) => ({
					id: r.id,
					action: r.action,
					note: r.note,
					editedBy: r.editedBy,
					editedAt: r.editedAt
				}))
			: [],
		defaults: defaultShootTemplates()
	};
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');
const noteOf = (f: FormData) =>
	text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
const NO_NOTE = 'Say in a few words what you changed.';
const STALE =
	'Someone changed the templates while you were editing. Your changes are kept below. Reload to see theirs, then try again.';

function parse(f: FormData): unknown {
	try {
		return JSON.parse(text(f, 'items'));
	} catch {
		return null;
	}
}

/** Checks and saves what the form sent; a refusal is returned as a `fail`. */
async function checkAndSave(f: FormData, rota: string) {
	const note = noteOf(f);
	const checked = validateTemplateItems(parse(f));
	if (!checked.ok)
		return { failed: fail(400, { message: checked.message, problems: checked.problems }) };
	if (!note)
		return { failed: fail(400, { message: NO_NOTE, noteProblem: true, items: checked.items }) };
	const r = await saveShootTemplates(
		env.DB,
		checked.items,
		note,
		rota,
		text(f, 'baseUpdatedAt') || undefined
	);
	if (!r.ok) {
		if (r.problem === 'conflict')
			return { failed: fail(409, { stale: true, message: STALE, items: checked.items }) };
		return { failed: fail(400, { message: DOC_PROBLEM_WORDS[r.problem], items: checked.items }) };
	}
	return { saved: r.doc, note, items: checked.items };
}

export const actions: Actions = {
	/** Save the working copy; the form still offers the last published list. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const r = await checkAndSave(await request.formData(), rota);
		if (r.failed) return r.failed;
		return { message: 'Saved. It goes live when you publish.', updatedAt: r.saved.updatedAt };
	},

	/** Save, then make it live: Post a shoot offers it at once. */
	publish: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const r = await checkAndSave(await request.formData(), rota);
		if (r.failed) return r.failed;
		const p = await publishShootTemplates(env.DB, rota, r.note);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], items: r.items });
		return { message: 'Published. Post a shoot offers these now.', updatedAt: p.doc.updatedAt };
	},

	/** Bring an old version back into the working copy; it goes live only when published. */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreShootTemplates(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the draft. Publish it to make it live.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Hide the edited list: the built-in templates show again. Keeps the document and every version. */
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const r = await archiveShootTemplates(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'Post a shoot offers the built-in templates again.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Bring an archived list back. */
	unarchive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'shoots.manage', url);
		const r = await unarchiveShootTemplates(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The shoot templates are back.', updatedAt: r.doc.updatedAt };
	}
};
