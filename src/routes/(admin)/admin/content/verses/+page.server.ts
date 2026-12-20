// The daily verse: no page shows these words since Home was redesigned, so the editor went (Nathan,
// 2026-12-19, docs/LEADER-PAGES-PLAN.md step 11). What was written is still stored (`documents`, kind `verses`).
// The address forwards to Website and words; the actions stay for a tab left open on the old build.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS } from '#lib/server/documents.js';
import {
	archiveVerses,
	publishVerses,
	restoreVerses,
	saveVerses,
	unarchiveVerses
} from '#lib/server/daily-verse.js';
import { validateVerseItems, validateVerseSettings } from '#lib/daily-verse.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'verses.edit', url);
	redirect(308, '/admin/content');
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');
const noteOf = (f: FormData) =>
	text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note);
const NO_NOTE = 'Say in a few words what you changed.';
const STALE =
	'Someone changed the verses while you were editing. Your changes are kept below. Reload to see theirs, then try again.';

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
	const checked = validateVerseItems(parse(f));
	if (!checked.ok)
		return { failed: fail(400, { message: checked.message, problems: checked.problems }) };
	const set = validateVerseSettings({ version: text(f, 'version'), credit: text(f, 'credit') });
	if (!set.ok)
		return {
			failed: fail(400, {
				message: set.message,
				settingsProblem: { field: set.field, message: set.message },
				items: checked.items
			})
		};
	if (!note)
		return { failed: fail(400, { message: NO_NOTE, noteProblem: true, items: checked.items }) };
	const r = await saveVerses(
		env.DB,
		checked.items,
		set.settings,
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
		const { rota } = requireCan(locals, 'verses.edit', url);
		const r = await checkAndSave(await request.formData(), rota);
		if (r.failed) return r.failed;
		return { message: 'Saved. It goes live when you publish.', updatedAt: r.saved.updatedAt };
	},

	/** Save, then make it live: what people see changes at once. */
	publish: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'verses.edit', url);
		const r = await checkAndSave(await request.formData(), rota);
		if (r.failed) return r.failed;
		const p = await publishVerses(env.DB, rota, r.note);
		if (!p.ok) return fail(400, { message: DOC_PROBLEM_WORDS[p.problem], items: r.items });
		return { message: 'Published. People see it now.', updatedAt: p.doc.updatedAt };
	},

	/** Bring an old version back into the working copy; it goes live only when published. */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'verses.edit', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreVerses(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back in the draft. Publish it to make it live.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	},

	/** Back to the built-in list: hides the document, keeps every version. */
	archive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'verses.edit', url);
		const r = await archiveVerses(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The hub uses the built-in verses again.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an archived list back. */
	unarchive: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'verses.edit', url);
		const r = await unarchiveVerses(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'Your verses are back.', updatedAt: r.doc.updatedAt };
	}
};
