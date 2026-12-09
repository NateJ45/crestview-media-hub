// Hub settings (/admin/content/settings): the Watch page player and the "Being checked" marks.
// Layout guards do not cover form actions, so the load and every action check 'settings.edit'.
// The Youth account and Team focus switches also need 'settings.safeguarding' (leaders and
// admins); anyone else's Save keeps them as saved and Restore refuses a version that moves them.
// A setting has no draft: Save publishes at once, with the person's note, and so does Restore.
// Archive, never delete: nothing here removes the document or a revision.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import {
	CHECKED_KEYS,
	HUB_SETTINGS_DEFAULTS,
	mergeHubSettings,
	parseLeads,
	validateHubSettings,
	type CheckedKey,
	type HubSettings
} from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { getCoordinatorNames } from '#lib/server/coordinator-names.js';
import { isPublicReady, listMedia, mediaImage } from '#lib/server/media.js';
import { can } from '#lib/server/access.js';
import { audit } from '#lib/server/db.js';
import {
	DOC_LIMITS,
	DOC_PROBLEM_WORDS,
	getRevision,
	listRevisions
} from '#lib/server/documents.js';
import {
	getHubSettingsDoc,
	restoreHubSettings,
	saveHubSettings,
	settingsOfDoc
} from '#lib/server/hub-settings.js';
import { subsplashStatus } from '#lib/server/subsplash.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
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
};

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
		...(can(locals.roles, 'rota.edit') ? [] : (['coverCascade', 'coverCascadeHours'] as const))
	];
	return keys.some((k) => now[k] !== then[k]);
}

export const actions: Actions = {
	/** Save and publish at once. */
	save: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'settings.edit', url);
		const f = await request.formData();
		const values = {
			liveEmbedUrl: text(f, 'liveEmbedUrl').trim(),
			checked: Object.fromEntries(CHECKED_KEYS.map((k) => [k, f.has(`checked_${k}`)])) as Record<
				CheckedKey,
				boolean
			>,
			youthAccount: f.has('youthAccount'),
			teamFocus: f.has('teamFocus'),
			coverCascade: f.has('coverCascade'),
			bandRota: f.has('bandRota'),
			teamChat: f.has('teamChat'),
			chatMinors: f.has('chatMinors'),
			gifSearch: f.has('gifSearch'),
			chatDirect: f.has('chatDirect'),
			chatVoice: f.has('chatVoice'),
			chatHubRooms: f.has('chatHubRooms'),
			chatAi: f.has('chatAi'),
			chatAiDailyCents: Number(text(f, 'chatAiDailyCents') || NaN),
			chatAiPersonLimit: Number(text(f, 'chatAiPersonLimit') || NaN),
			voiceMinutesCap: Number(text(f, 'voiceMinutesCap') || NaN),
			coverCascadeHours: Number(text(f, 'coverCascadeHours') || NaN),
			subsplashFeed: f.has('subsplashFeed'),
			creativeLeads: parseLeads(text(f, 'creativeLeads')),
			worshipLeads: parseLeads(text(f, 'worshipLeads')),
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
		if (!f.has('worshipLeads')) values.worshipLeads = before.worshipLeads;
		if (!f.has('voiceMinutesCap')) values.voiceMinutesCap = before.voiceMinutesCap;
		if (!f.has('chatAiDailyCents')) values.chatAiDailyCents = before.chatAiDailyCents;
		if (!f.has('chatAiPersonLimit')) values.chatAiPersonLimit = before.chatAiPersonLimit;
		if (![...f.keys()].some((k) => k.startsWith('leaderPhoto_')))
			values.leaderPhotos = before.leaderPhotos;
		if (!can(locals.roles, 'settings.safeguarding')) {
			values.bandRota = before.bandRota;
			values.youthAccount = before.youthAccount;
			values.teamFocus = before.teamFocus;
			values.teamChat = before.teamChat;
			values.chatMinors = before.chatMinors;
			values.gifSearch = before.gifSearch;
			values.chatDirect = before.chatDirect;
			values.chatVoice = before.chatVoice;
			values.chatHubRooms = before.chatHubRooms;
			values.chatAi = before.chatAi;
			values.chatAiDailyCents = before.chatAiDailyCents;
			values.chatAiPersonLimit = before.chatAiPersonLimit;
			values.voiceMinutesCap = before.voiceMinutesCap;
		}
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
			before.teamChat !== checked.settings.teamChat ||
			before.chatMinors !== checked.settings.chatMinors ||
			before.gifSearch !== checked.settings.gifSearch ||
			before.chatDirect !== checked.settings.chatDirect ||
			before.chatVoice !== checked.settings.chatVoice ||
			before.chatHubRooms !== checked.settings.chatHubRooms ||
			before.chatAi !== checked.settings.chatAi ||
			before.chatAiDailyCents !== checked.settings.chatAiDailyCents ||
			before.chatAiPersonLimit !== checked.settings.chatAiPersonLimit ||
			before.voiceMinutesCap !== checked.settings.voiceMinutesCap
		)
			await audit(env.DB, rota, 'chatSetting', {
				on: checked.settings.teamChat,
				minors: checked.settings.chatMinors,
				gifs: checked.settings.gifSearch,
				direct: checked.settings.chatDirect,
				voice: checked.settings.chatVoice,
				hubRooms: checked.settings.chatHubRooms,
				ai: checked.settings.chatAi,
				aiCents: checked.settings.chatAiDailyCents,
				aiPerson: checked.settings.chatAiPersonLimit,
				voiceCap: checked.settings.voiceMinutesCap
			});
		if (
			before.coverCascade !== checked.settings.coverCascade ||
			before.coverCascadeHours !== checked.settings.coverCascadeHours
		)
			await audit(env.DB, rota, 'coverCascadeSetting', {
				on: checked.settings.coverCascade,
				hours: checked.settings.coverCascadeHours
			});
		if (before.bandRota !== checked.settings.bandRota)
			await audit(env.DB, rota, 'bandRotaSetting', { on: checked.settings.bandRota });
		if (before.subsplashFeed !== checked.settings.subsplashFeed)
			await audit(env.DB, rota, 'subsplashFeedSetting', { on: checked.settings.subsplashFeed });
		return { message: 'Saved. The change is live now.', updatedAt: r.doc.updatedAt };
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
