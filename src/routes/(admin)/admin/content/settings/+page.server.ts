// Hub settings (/admin/content/settings): the three form links and the "Being checked" marks.
// Layout guards do not cover form actions, so the load and every action check 'settings.edit'.
// A setting has no draft: Save publishes at once, with the person's note, and so does Restore.
// Archive, never delete: nothing here removes the document or a revision.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import {
	CHECKED_KEYS,
	HUB_SETTINGS_DEFAULTS,
	validateHubSettings,
	type CheckedKey
} from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { DOC_LIMITS, DOC_PROBLEM_WORDS, listRevisions } from '#lib/server/documents.js';
import {
	getHubSettingsDoc,
	restoreHubSettings,
	saveHubSettings,
	settingsOfDoc
} from '#lib/server/hub-settings.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'settings.edit', url);
	const doc = await getHubSettingsDoc(env.DB);
	return {
		settings: settingsOfDoc(doc),
		builtIn: HUB_SETTINGS_DEFAULTS,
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
	/** Save and publish at once. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'settings.edit', url);
		const f = await request.formData();
		const values = {
			joinFormUrl: text(f, 'joinFormUrl').trim(),
			trainingFormUrl: text(f, 'trainingFormUrl').trim(),
			problemFormUrl: text(f, 'problemFormUrl').trim(),
			liveEmbedUrl: text(f, 'liveEmbedUrl').trim(),
			checked: Object.fromEntries(CHECKED_KEYS.map((k) => [k, f.has(`checked_${k}`)])) as Record<
				CheckedKey,
				boolean
			>,
			youthAccount: f.has('youthAccount'),
			teamFocus: f.has('teamFocus'),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		const checked = validateHubSettings(values);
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
		const r = await saveHubSettings(
			env.DB,
			checked.settings,
			values.note,
			rota,
			text(f, 'baseUpdatedAt') || undefined
		);
		if (!r.ok) {
			if (r.problem === 'conflict')
				return fail(409, {
					stale: true,
					message:
						'Someone changed these settings while you were editing. Your changes are kept below. Reload to see theirs, then save again.',
					values
				});
			return fail(400, { message: DOC_PROBLEM_WORDS[r.problem], values });
		}
		return { message: 'Saved. The change is live now.', updatedAt: r.doc.updatedAt };
	},

	/** Bring an old version back; it is live at once. */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'settings.edit', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		const r = await restoreHubSettings(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back and live now.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	}
};
