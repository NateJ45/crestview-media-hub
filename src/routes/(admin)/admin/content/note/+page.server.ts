// The leaders note: no page shows these words since Home was redesigned, so the editor went (Nathan,
// 2026-12-19, docs/LEADER-PAGES-PLAN.md step 11). What was written is still stored (`documents`, kind `note`).
// The address forwards to Website and words; the actions stay for a tab left open on the old build.
import { env } from 'cloudflare:workers';
import { fail, redirect } from '@sveltejs/kit';
import { validateNote } from '#lib/coordinator-note.js';
import { saveNote, takeNoteDown } from '#lib/server/coordinator-note.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'news.edit', url);
	redirect(308, '/admin/content');
};

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'news.edit', url);
		const f = await request.formData();
		const values = {
			title: text(f, 'title'),
			body: text(f, 'body'),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const checked = validateNote(values);
		if (!checked.ok)
			return fail(400, {
				message: 'Some of this needs another look. The problems are beside the fields.',
				problems: checked.problems,
				values
			});
		if (!values.note)
			return fail(400, {
				message: 'Say in a few words what you changed.',
				problems: [{ field: 'note', message: 'Say in a few words what you changed.' }],
				values
			});
		const r = await saveNote(
			env.DB,
			{ title: checked.title, body: checked.body },
			values.note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message:
						'Someone changed the note while you were editing. Your words are kept below. Reload to see theirs, then save again.',
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		return {
			message: 'Saved. The note is live and everyone reads it once.',
			updatedAt: r.doc.updatedAt
		};
	},

	/** Nobody sees it any more. The words and their history stay, and a later save brings it back. */
	takedown: async ({ locals, url }) => {
		const { rota } = requireCan(locals, 'news.edit', url);
		const r = await takeNoteDown(env.DB, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return { message: 'The note is down. Nobody sees it.', down: true };
	}
};
