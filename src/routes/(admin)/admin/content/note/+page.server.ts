// The coordinators' note (/admin/content/note): one note, live at once on Save (a new version
// everyone reads once), taken down with "Take the note down" (archived, history kept). Layout
// guards do not cover form actions, so the load and every action check 'news.edit'.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { NOTE_BODY_MAX, NOTE_TITLE_MAX, validateNote } from '#lib/coordinator-note.js';
import { getNoteDoc, saveNote, takeNoteDown } from '#lib/server/coordinator-note.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'news.edit', url);
	const doc = await getNoteDoc(env.DB);
	return {
		limits: { title: NOTE_TITLE_MAX, body: NOTE_BODY_MAX },
		// What the form opens with: the saved words, or nothing before the first note.
		note: doc ? { title: doc.title, body: doc.body } : { title: '', body: '' },
		doc: doc
			? {
					status: doc.status,
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null
	};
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
