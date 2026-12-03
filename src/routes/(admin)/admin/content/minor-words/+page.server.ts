// Under-18 consent words (/admin/content/minor-words): the one plain sentence under each
// consent switch on the under-18 card. Layout guards do not cover form actions, so the load and
// every action check 'minors.manage'. Save publishes at once, with the person's note; Restore
// brings an old version back. Archive, never delete: nothing here removes the document.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import {
	CONSENT_SENTENCE_DEFAULTS,
	SENTENCE_MAX,
	mergeConsentSentences,
	validateConsentSentences
} from '#lib/minor-words.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import { requireCan } from '#lib/server/guards.js';
import {
	getConsentSentencesDoc,
	restoreConsentSentences,
	saveConsentSentences
} from '#lib/server/minor-words.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'minors.manage', url);
	const doc = await getConsentSentencesDoc(env.DB);
	return {
		max: SENTENCE_MAX,
		builtIn: CONSENT_SENTENCE_DEFAULTS,
		// What the form opens with: the saved words over the draft defaults.
		sentences: mergeConsentSentences(doc?.meta),
		doc: doc
			? {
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

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

export const actions: Actions = {
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'minors.manage', url);
		const f = await request.formData();
		const values = {
			team: text(f, 'team'),
			website: text(f, 'website'),
			social: text(f, 'social'),
			sharing: text(f, 'sharing'),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const checked = validateConsentSentences(values);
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
		const r = await saveConsentSentences(
			env.DB,
			checked.sentences,
			values.note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message:
						'Someone changed these words while you were editing. Yours are kept below. Reload to see theirs, then save again.',
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		return { message: 'Saved. The words are live now.', updatedAt: r.doc.updatedAt };
	},

	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'minors.manage', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreConsentSentences(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back and live now.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	}
};
