// Church staff: edit the working copy, Save, Publish, bring an old version back.
// Layout guards do not cover form actions, so the load and every action check 'staff.edit'.
// Archive, never delete: people are archived inside the list; no route deletes a document.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	archiveStaff,
	getStaffDoc,
	staffEditorItems,
	publishStaff,
	restoreStaff,
	saveStaff,
	saveStaffPhoto,
	unarchiveStaff
} from '#lib/server/church-staff.js';
import { AVATAR_PROBLEM_WORDS, type AvatarFile } from '#lib/server/profiles.js';
import { PROFILE_LIMITS } from '#lib/profiles.js';
import { defaultStaffItems, readStaffItems, validateStaffItems } from '#lib/church-staff.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'staff.edit', url);
	const doc = await getStaffDoc(env.DB);
	return {
		items: staffEditorItems(doc),
		builtIn: defaultStaffItems(),
		/** The published list readers see, or null before a publish. */
		live: (doc?.published && readStaffItems(doc.published.meta)) || null,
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

async function avatarFile(v: FormDataEntryValue | null, max: number): Promise<AvatarFile | null> {
	if (!(v instanceof File) || v.size === 0) return null;
	// Too large: do not even read it (checkAvatarFile says why).
	if (v.size > max) return { mime: v.type, bytes: new Uint8Array(max + 1) };
	return { mime: v.type, bytes: new Uint8Array(await v.arrayBuffer()) };
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');
const noteOf = (f: FormData) =>
	text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
const NO_NOTE = 'Say in a few words what you changed.';
const STALE =
	'Someone changed the staff list while you were editing. Your changes are kept below. Reload to see theirs, then try again.';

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
	const checked = validateStaffItems(parse(f));
	if (!checked.ok)
		return { failed: fail(400, { message: checked.message, problems: checked.problems }) };
	if (!note)
		return { failed: fail(400, { message: NO_NOTE, noteProblem: true, items: checked.items }) };
	const r = await saveStaff(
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
	/** Save the working copy; readers still see the last published list. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'staff.edit', url);
		const r = await checkAndSave(await request.formData(), rota);
		if (r.failed) return r.failed;
		return { message: 'Saved. It goes live when you publish.', updatedAt: r.saved.updatedAt };
	},

	/** Save, then make it live: what people see changes at once. */
	publish: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'staff.edit', url);
		const r = await checkAndSave(await request.formData(), rota);
		if (r.failed) return r.failed;
		const p = await publishStaff(env.DB, rota, r.note);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], items: r.items });
		return { message: 'Published. People see it now.', updatedAt: p.doc.updatedAt };
	},

	/** Bring an old version back into the working copy; it goes live only when published. */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'staff.edit', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreStaff(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the draft. Publish it to make it live.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Hide the whole list from the directory: keeps the document and every version. */
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'staff.edit', url);
		const r = await archiveStaff(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The directory hides the church staff list.', updatedAt: r.doc.updatedAt };
	},

	/**
	 * Stores one cropped photo (fields `big` 256px and `small` 96px) and returns its id as
	 * `photo`. The editor then puts the id on the item in the working copy; it goes live with
	 * Publish. Nothing is deleted.
	 */
	photo: async ({ request, locals, url }) => {
		requireCan(locals, 'staff.edit', url);
		const f = await request.formData();
		const r = await saveStaffPhoto(env.MEDIA, {
			big: await avatarFile(f.get('big'), PROFILE_LIMITS.bigBytes),
			small: await avatarFile(f.get('small'), PROFILE_LIMITS.smallBytes)
		});
		if (!r.ok) return fail(400, { message: AVATAR_PROBLEM_WORDS[r.problem] });
		return { photo: r.id };
	},

	/** Bring an archived list back. */
	unarchive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'staff.edit', url);
		const r = await unarchiveStaff(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The church staff list is back.', updatedAt: r.doc.updatedAt };
	}
};
