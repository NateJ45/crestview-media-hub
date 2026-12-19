// Links and checks (was /admin/content/settings, step 11 part 5): the Watch page player, the leaders'
// names and faces and the "Being checked" marks, now the `?show=links` part of /admin/switches. It
// is for 'settings.edit' on the load and on every action (layout guards do not cover form actions).
// Each setting saves on its own (`?/set`, src/lib/hub-setting-set.ts): the leaders' switches also
// need 'settings.safeguarding' and Ask in turn 'rota.edit', and Restore refuses a version that
// moves one this person may not change. No draft: a change is live at once, and so is Restore.
// Archive, never delete: nothing here removes the document or a revision.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { HUB_SETTINGS_DEFAULTS, mergeHubSettings, type HubSettings } from '#lib/hub-settings.js';
import {
	applySetting,
	isSettingKey,
	settingCap,
	settingLabel,
	settingValue
} from '#lib/hub-setting-set.js';
import { requireCan } from '#lib/server/guards.js';
import { getCoordinatorNames } from '#lib/server/coordinator-names.js';
import { isPublicReady, listMedia, mediaImage } from '#lib/server/media.js';
import { can } from '#lib/server/access.js';
import { audit } from '#lib/server/db.js';
import { DOC_PROBLEM_WORDS, getRevision, listRevisions } from '#lib/server/documents.js';
import {
	getHubSettingsDoc,
	restoreHubSettings,
	saveHubSettings,
	settingsOfDoc
} from '#lib/server/hub-settings.js';
import { subsplashStatus } from '#lib/server/subsplash.js';
import type { Actions } from '@sveltejs/kit';

/** The Links and checks data, for someone who may open it (the guard is the old page's own). */
export async function linksData(locals: App.Locals, url: URL) {
	requireCan(locals, 'settings.edit', url);
	const doc = await getHubSettingsDoc(env.DB);
	const settings = settingsOfDoc(doc);
	const [coordinators, ready, subsplash, revisions] = await Promise.all([
		getCoordinatorNames(env.DB),
		listMedia(env.DB, { filter: 'ready', kind: 'image' }),
		// Whether the keys are set (never the keys) and how the last read went.
		subsplashStatus(env.DB, env),
		doc ? listRevisions(env.DB, doc.id) : []
	]);
	return {
		settings,
		subsplash,
		// "Who to look for": every name the public pages show, each with a library picture or none.
		leaderNames: [
			...new Set([...coordinators, ...settings.creativeLeads, ...settings.worshipLeads])
		],
		photos: ready.filter(isPublicReady).map((m) => {
			const img = mediaImage(m);
			return { ref: `media:${m.id}`, src: img.src, alt: m.alt };
		}),
		// "Ask in turn" changes how the rota is covered: only someone who may edit the rota turns it.
		canCascade: can(locals.roles, 'rota.edit'),
		// The Youth account and Team focus switches: leaders and admins only.
		canSafeguard: can(locals.roles, 'settings.safeguarding'),
		builtIn: HUB_SETTINGS_DEFAULTS,
		doc: doc
			? {
					updatedAt: doc.updatedAt,
					updatedBy: doc.updatedBy,
					published: doc.published ? { at: doc.published.at, by: doc.published.by } : null
				}
			: null,
		revisions: revisions.slice(0, 30).map((r) => ({
			id: r.id,
			action: r.action,
			note: r.note,
			editedBy: r.editedBy,
			editedAt: r.editedAt
		}))
	};
}

const text = (f: FormData, k: string) => String(f.get(k) ?? '');

/** Would bringing back this version move a switch this person may not change? */
async function changesLeaderSwitches(locals: App.Locals, revisionId: number): Promise<boolean> {
	const doc = await getHubSettingsDoc(env.DB);
	const rev = doc ? await getRevision(env.DB, doc.id, revisionId) : null;
	if (!rev) return false;
	const now = settingsOfDoc(doc);
	const then = mergeHubSettings(rev.meta);
	const keys: (keyof HubSettings)[] = [
		...(can(locals.roles, 'settings.safeguarding')
			? []
			: ([
					'youthAccount',
					'teamFocus',
					'bandRota',
					'teamChat',
					'chatMinors',
					'gifSearch',
					'chatDirect',
					'chatVoice',
					'chatHubRooms',
					'chatAi',
					'chatAiDailyCents',
					'chatAiPersonLimit',
					'voiceMinutesCap'
				] as const)),
		...(can(locals.roles, 'rota.edit') ? [] : (['coverCascade', 'coverCascadeHours'] as const)),
		...(can(locals.roles, 'worship.manage') ? [] : (['orderLateHour'] as const))
	];
	return keys.some((k) => now[k] !== then[k]);
}

/** The audit rows the old Save wrote, for whatever changed between two saved copies. */
async function auditSettings(rota: string, before: HubSettings, after: HubSettings) {
	const chatKeys = [
		'teamChat',
		'chatMinors',
		'gifSearch',
		'chatDirect',
		'chatVoice',
		'chatHubRooms',
		'chatAi',
		'chatAiDailyCents',
		'chatAiPersonLimit',
		'voiceMinutesCap'
	] as const;
	if (chatKeys.some((k) => before[k] !== after[k]))
		await audit(env.DB, rota, 'chatSetting', {
			on: after.teamChat,
			minors: after.chatMinors,
			gifs: after.gifSearch,
			direct: after.chatDirect,
			voice: after.chatVoice,
			hubRooms: after.chatHubRooms,
			ai: after.chatAi,
			aiCents: after.chatAiDailyCents,
			aiPerson: after.chatAiPersonLimit,
			voiceCap: after.voiceMinutesCap
		});
	if (
		before.coverCascade !== after.coverCascade ||
		before.coverCascadeHours !== after.coverCascadeHours
	)
		await audit(env.DB, rota, 'coverCascadeSetting', {
			on: after.coverCascade,
			hours: after.coverCascadeHours
		});
	if (before.bandRota !== after.bandRota)
		await audit(env.DB, rota, 'bandRotaSetting', { on: after.bandRota });
	if (before.subsplashFeed !== after.subsplashFeed)
		await audit(env.DB, rota, 'subsplashFeedSetting', { on: after.subsplashFeed });
}

export const linksActions: Actions = {
	/** One setting, saved and live at once (the page's Undo posts the old value the same way). */
	set: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'settings.edit', url);
		const f = await request.formData();
		const key = f.get('key');
		if (!isSettingKey(key)) return fail(400, { message: 'That setting is not on the list.' });
		const cap = settingCap(key);
		if (cap && !can(locals.roles, cap))
			return fail(403, { message: 'Only a leader can change this one.', key });
		const raw = text(f, 'value');
		// Read what is saved now and lay the one value over it, so two people changing different
		// settings never undo each other. A save that loses a race reads again once.
		for (let attempt = 0; attempt < 2; attempt++) {
			const doc = await getHubSettingsDoc(env.DB);
			const before = settingsOfDoc(doc);
			const r = applySetting(before, key, raw);
			if (!r.ok) return fail(400, { message: r.message, key });
			if (settingValue(before, key) === settingValue(r.settings, key))
				return { message: r.message, key, unchanged: true };
			const saved = await saveHubSettings(
				env.DB,
				r.settings,
				`Changed ${settingLabel(key)}`,
				rota,
				doc?.updatedAt
			);
			if (saved.ok) {
				await auditSettings(rota, before, r.settings);
				return { message: r.message, key, before: settingValue(before, key) };
			}
			if (saved.problem !== 'conflict')
				return fail(400, { message: DOC_PROBLEM_WORDS[saved.problem], key });
		}
		return fail(409, { message: 'Someone else was saving at the same moment. Try again.', key });
	},

	/** Bring an old version back; it is live at once. */
	restore: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'settings.edit', url);
		const id = Number(text(await request.formData(), 'revision'));
		if (!Number.isInteger(id)) return fail(400, { message: 'Pick a version to bring back.' });
		if (await changesLeaderSwitches(locals, id))
			return fail(400, {
				message:
					'That version has a switch set differently that only a leader can change. Ask a leader to bring it back.'
			});
		const r = await restoreHubSettings(env.DB, id, rota);
		if (!r.ok) return fail(400, { message: DOC_PROBLEM_WORDS[r.problem] });
		return {
			message: 'That version is back and live now.',
			updatedAt: r.doc.updatedAt,
			restored: true
		};
	}
};
