// One social desk list: edit the working copy, Save, Publish, bring an old version back.
// Layout guards do not cover form actions, so the load and every action check 'social.manage'.
// Archive, never delete: items are archived inside the list; no route deletes a document.
import { env } from 'cloudflare:workers';
import { error, fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import { youthAccountOn } from '#lib/server/hub-settings.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	archiveSocialList,
	editorItems,
	getSocialDoc,
	publishSocialList,
	restoreSocialList,
	saveSocialList,
	unarchiveSocialList
} from '#lib/server/social-lists.js';
import {
	defaultItems,
	socialList,
	readSocialItems,
	validateSocialItems
} from '#lib/social-lists.js';
import type { Actions, PageServerLoad } from './$types';

/**
 * The list, and who may edit it: Main lists need social.manage, youth lists need
 * social.youth.approve and the hub setting "Youth account" on (a 404 while it is off).
 */
async function listOr404(locals: App.Locals, url: URL, key: string) {
	const def = socialList(key);
	if (!def) error(404, 'That list does not exist.');
	if (def.youth) {
		if (!(await youthAccountOn(env.DB))) error(404, 'That list does not exist.');
		const { rota } = requireCan(locals, 'social.youth.approve', url);
		return { def, rota };
	}
	const { rota } = requireCan(locals, 'social.manage', url);
	return { def, rota };
}

export const load: PageServerLoad = async ({ locals, url, params }) => {
	const { def } = await listOr404(locals, url, params.list);
	const doc = await getSocialDoc(env.DB, def.key);
	return {
		/** Website and words is behind them; a youth approver has only these lists. */
		fromWords: can(locals.roles, 'content.list'),
		list: { key: def.key, title: def.title, hint: def.hint, where: def.where, fields: def.fields },
		items: editorItems(def.key, doc),
		builtIn: defaultItems(def.key),
		/** The published list readers see, or null before a publish. */
		live: (doc?.published && readSocialItems(def.key, doc.published.meta)) || null,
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

function parse(f: FormData): unknown {
	try {
		return JSON.parse(text(f, 'items'));
	} catch {
		return null;
	}
}

const STALE =
	'Someone changed this list while you were editing. Your changes are kept below. Reload to see theirs, then try again.';

export const actions: Actions = {
	/** Save the working copy; readers still see the last published list. */
	save: async ({ request, locals, url, params }) => {
		const { def, rota } = await listOr404(locals, url, params.list);
		const f = await request.formData();
		const note = noteOf(f);
		const checked = validateSocialItems(def.key, parse(f));
		if (!checked.ok) return fail(400, { message: checked.message, problems: checked.problems });
		if (!note) return fail(400, { message: NO_NOTE, noteProblem: true, items: checked.items });
		const r = await saveSocialList(
			env.DB,
			def.key,
			checked.items,
			note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, { stale: true, message: STALE, items: checked.items });
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], items: checked.items });
		}
		return { message: 'Saved. It goes live when you publish.', updatedAt: r.doc.updatedAt };
	},

	/** Save, then make it live: what people see changes at once. */
	publish: async ({ request, locals, url, params }) => {
		const { def, rota } = await listOr404(locals, url, params.list);
		const f = await request.formData();
		const note = noteOf(f);
		const checked = validateSocialItems(def.key, parse(f));
		if (!checked.ok) return fail(400, { message: checked.message, problems: checked.problems });
		if (!note) return fail(400, { message: NO_NOTE, noteProblem: true, items: checked.items });
		const saved = await saveSocialList(
			env.DB,
			def.key,
			checked.items,
			note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!saved.ok) {
			if (saved.problem === 'conflict')
				return fail(409, { stale: true, message: STALE, items: checked.items });
			return fail(400, { message: DOC_PROBLEM_WORDS[saved.problem], items: checked.items });
		}
		const r = await publishSocialList(env.DB, def.key, rota, note);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], items: checked.items });
		return { message: 'Published. People see it now.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an old version back into the working copy; it goes live only when published. */
	restore: async ({ request, locals, url, params }) => {
		const { def, rota } = await listOr404(locals, url, params.list);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreSocialList(env.DB, def.key, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the draft. Publish it to make it live.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Back to the built-in list: hides the document, keeps every version. */
	archive: async ({ locals, url, params }) => {
		const { def, rota } = await listOr404(locals, url, params.list);
		const r = await archiveSocialList(env.DB, def.key, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The hub uses the built-in list again.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an archived list back. */
	unarchive: async ({ locals, url, params }) => {
		const { def, rota } = await listOr404(locals, url, params.list);
		const r = await unarchiveSocialList(env.DB, def.key, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Your list is back.', updatedAt: r.doc.updatedAt };
	}
};
