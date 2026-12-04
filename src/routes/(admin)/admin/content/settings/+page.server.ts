// Hub settings (/admin/content/settings): the three form links and the "Being checked" marks.
// Layout guards do not cover form actions, so the load and every action check 'settings.edit'.
// A setting has no draft: Save publishes at once, with the person's note, and so does Restore.
// Archive, never delete: nothing here removes the document or a revision.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import {
	CHECKED_KEYS,
	HUB_SETTINGS_DEFAULTS,
	parseLeads,
	validateHubSettings,
	type CheckedKey
} from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { getCoordinatorNames } from '#lib/server/coordinator-names.js';
import { isPublicReady, listMedia, mediaImage } from '#lib/server/media.js';
import { can } from '#lib/server/access.js';
import { audit } from '#lib/server/db.js';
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
	const settings = settingsOfDoc(doc);
	const [coordinators, ready] = await Promise.all([
		getCoordinatorNames(env.DB),
		listMedia(env.DB, { filter: 'ready', kind: 'image' })
	]);
	return {
		settings,
		// "Who to look for": every name the public pages show, each with a library picture or none.
		leaderNames: [...new Set([...coordinators, ...settings.creativeLeads])],
		photos: ready.filter(isPublicReady).map((m) => {
			const img = mediaImage(m);
			return { ref: `media:${m.id}`, src: img.src, alt: m.alt };
		}),
		// "Ask in turn" changes how the rota is covered: only someone who may edit the rota turns it.
		canCascade: can(locals.roles, 'rota.edit'),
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
			coverCascade: f.has('coverCascade'),
			coverCascadeHours: Number(text(f, 'coverCascadeHours') || NaN),
			creativeLeads: parseLeads(text(f, 'creativeLeads')),
			// One hidden field per leader (`leaderPhoto_<name>`); an empty one means no picture.
			leaderPhotos: Object.fromEntries(
				[...f.entries()]
					.filter(([k, v]) => k.startsWith('leaderPhoto_') && typeof v === 'string' && v)
					.map(([k, v]) => [k.slice('leaderPhoto_'.length), String(v)])
			),
			note: text(f, 'note').replace(/\s+/g, ' ').trim().slice(0, DOC_LIMITS.note)
		};
		// "Ask in turn" is for someone who may edit the rota; anyone else keeps what is saved.
		const before = settingsOfDoc(await getHubSettingsDoc(env.DB));
		if (!f.has('coverCascadeHours')) values.coverCascadeHours = before.coverCascadeHours;
		if (!f.has('creativeLeads')) values.creativeLeads = before.creativeLeads;
		if (![...f.keys()].some((k) => k.startsWith('leaderPhoto_')))
			values.leaderPhotos = before.leaderPhotos;
		if (!can(locals.roles, 'rota.edit')) {
			values.coverCascade = before.coverCascade;
			values.coverCascadeHours = before.coverCascadeHours;
		}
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
		if (
			before.coverCascade !== checked.settings.coverCascade ||
			before.coverCascadeHours !== checked.settings.coverCascadeHours
		)
			await audit(env.DB, rota, 'coverCascadeSetting', {
				on: checked.settings.coverCascade,
				hours: checked.settings.coverCascadeHours
			});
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
