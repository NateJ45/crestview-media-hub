// One brand kit list: edit the working copy, Save, Publish, bring an old version back.
// Layout guards do not cover form actions, so the load and every action check 'brand.edit'.
// Archive, never delete: items are archived inside the list; no route deletes a document. A file
// field is checked against the uploaded files, so a stale or invented id is refused. The files shelf
// (add, put away, bring back) sits under the editor of a list with a File field (`fileUpload`,
// `fileArchive`, `fileUnarchive`, brand-files-route.ts).
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import {
	brandList,
	defaultItems,
	fieldsWithFiles,
	readBrandItems,
	validateBrandItems
} from '#lib/brand.js';
import { brandFileActions, brandShelfLoad } from '#lib/server/brand-files-route.js';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	archiveBrandList,
	editorItems,
	fileOptions,
	getBrandDoc,
	listBrandFiles,
	publishBrandList,
	restoreBrandList,
	saveBrandList,
	unarchiveBrandList
} from '#lib/server/brand.js';
import type { Actions, PageServerLoad } from './$types';

function listOr404(locals: App.Locals, url: URL, key: string) {
	const def = brandList(key);
	if (!def) error(404, 'That list does not exist.');
	const { rota } = requireCan(locals, 'brand.edit', url);
	return { def, rota };
}

export const load: PageServerLoad = async ({ locals, url, params }) => {
	const { def } = listOr404(locals, url, params.list);
	const hasFile = def.fields.some((f) => f.key === 'file');
	// Only a list with a File field reads the shelf (files in use and put away).
	const [doc, shelf] = await Promise.all([
		getBrandDoc(env.DB, def.key),
		hasFile ? brandShelfLoad(locals, url) : undefined
	]);
	const files = shelf?.files ?? [];
	return {
		/** Uploaded files, put away ones too, for lists that have a File field (else absent). */
		shelf,
		list: {
			key: def.key,
			title: def.title,
			hint: def.hint,
			where: def.where,
			fields: fieldsWithFiles(def, fileOptions(files))
		},
		items: editorItems(def.key, doc),
		builtIn: defaultItems(def.key),
		/** The published list readers see, or null before a publish. */
		live: (doc?.published && readBrandItems(def.key, doc.published.meta)) || null,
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
	'Someone changed this list while you were editing. Your changes are kept below. Reload to see theirs, then try again.';

function parse(f: FormData): unknown {
	try {
		return JSON.parse(text(f, 'items'));
	} catch {
		return null;
	}
}

/** Checks and saves what the form sent; a refusal comes back as a `fail`. */
async function checkAndSave(
	f: FormData,
	key: NonNullable<ReturnType<typeof brandList>>['key'],
	rota: string
) {
	const note = noteOf(f);
	const files = fileOptions(await listBrandFiles(env.DB));
	const checked = validateBrandItems(key, parse(f), files);
	if (!checked.ok)
		return { failed: fail(400, { message: checked.message, problems: checked.problems }) };
	if (!note)
		return { failed: fail(400, { message: NO_NOTE, noteProblem: true, items: checked.items }) };
	const r = await saveBrandList(
		env.DB,
		key,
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
	...brandFileActions,

	/** Save the working copy; readers still see the last published list. */
	save: async ({ request, locals, url, params }) => {
		const { def, rota } = listOr404(locals, url, params.list);
		const r = await checkAndSave(await request.formData(), def.key, rota);
		if (r.failed) return r.failed;
		return { message: 'Saved. It goes live when you publish.', updatedAt: r.saved.updatedAt };
	},

	/** Save, then make it live: what people see changes at once. */
	publish: async ({ request, locals, url, params }) => {
		const { def, rota } = listOr404(locals, url, params.list);
		const r = await checkAndSave(await request.formData(), def.key, rota);
		if (r.failed) return r.failed;
		const p = await publishBrandList(env.DB, def.key, rota, r.note);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], items: r.items });
		return { message: 'Published. People see it now.', updatedAt: p.doc.updatedAt };
	},

	/** Bring an old version back into the working copy; it goes live only when published. */
	restore: async ({ request, locals, url, params }) => {
		const { def, rota } = listOr404(locals, url, params.list);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreBrandList(env.DB, def.key, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the draft. Publish it to make it live.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Back to the built-in lines: hides the document, keeps every version. */
	archive: async ({ locals, url, params }) => {
		const { def, rota } = listOr404(locals, url, params.list);
		const r = await archiveBrandList(env.DB, def.key, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The kit uses the built-in lines again.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an archived list back. */
	unarchive: async ({ locals, url, params }) => {
		const { def, rota } = listOr404(locals, url, params.list);
		const r = await unarchiveBrandList(env.DB, def.key, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Your list is back.', updatedAt: r.doc.updatedAt };
	}
};
