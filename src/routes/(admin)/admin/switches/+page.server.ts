// Switches (split from Rota setup, 2026-12-02): what is switched on in the hub, search upkeep
// and its AI switches, notifications to phones, the "Switching it on" cards and the booth code.
// Coordinators see where things stand and may reindex; each switch checks its own capability.
import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { isPushMode } from '#lib/push-rules.js';
import { isSetupCardId, visibleSetupCards } from '#lib/setup-steps.js';
import { listSends } from '#lib/server/email-sends.js';
import { audit, todayIso } from '#lib/server/db.js';
import { firstRunFor, markStep } from '#lib/server/first-run.js';
import { formsInApp } from '#lib/server/forms.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { pushSetting, pushStatus, sendSamples, sendTest, setPushMode } from '#lib/server/push.js';
import { providersFor, type AiEnv } from '#lib/server/search/ai/providers.js';
import { AI_FEATURES, aiStates, setAi, type AiFeature } from '#lib/server/search/ai/settings.js';
import { indexStatus, reindexAll } from '#lib/server/search/refresh.js';
import { setVoice, voiceOn } from '#lib/server/search/voice.js';
import { pcoState } from '#lib/server/planning-center.js';
import { worshipAiState } from '#lib/server/worship-ai.js';
import { fileActions } from '#lib/server/worship-file-actions.js';
import { loadWorshipList } from '#lib/server/worship-list.js';
import { worshipSwitchActions } from '#lib/server/worship-switch-actions.js';
import type { WorshipSwitchesData } from '#lib/worship-files.js';
import type { Actions, PageServerLoad } from './$types';

const providers = () => providersFor(env as unknown as AiEnv, { dev });

/** The worship rows this person may use, each null when they may not (docs/FEATURE-RULES.md "Worship documents"). */
async function worshipRows(roles: App.Locals['roles']): Promise<WorshipSwitchesData> {
	const manage = can(roles, 'worship.manage');
	const [ai, pco, list] = await Promise.all([
		can(roles, 'worship.ai') ? worshipAiState(env.DB, env) : null,
		can(roles, 'worship.planning') ? pcoState(env.DB, env) : null,
		manage ? loadWorshipList(env.DB, true) : null
	]);
	return { ai, pco, manage: list ? { targets: list.targets, noService: list.noService } : null };
}

export const load: PageServerLoad = async ({ locals, url }) => {
	// The page is for search.manage, and also for the people who need only the worship rows (a
	// worship leader): they get those rows and nothing of the other switches.
	const worshipOnly =
		!can(locals.roles, 'search.manage') &&
		(can(locals.roles, 'worship.manage') ||
			can(locals.roles, 'worship.ai') ||
			can(locals.roles, 'worship.planning'));
	if (worshipOnly) {
		requireCan(locals, 'admin.enter', url);
		return { worship: await worshipRows(locals.roles) };
	}
	requireCan(locals, 'search.manage', url);
	const person = personKey(locals);
	const [index, ai, setting, status, mine, sends, voice, worship] = await Promise.all([
		indexStatus(env.DB),
		providers().then((p) => aiStates(env.DB, p)),
		pushSetting(env.DB),
		pushStatus(env.DB, env, person),
		firstRunFor(env.DB, person),
		listSends(env.DB, 1),
		voiceOn(env.DB),
		worshipRows(locals.roles)
	]);
	// "Switching it on" cards: only for the people who can switch these on (admins), and only
	// the ones this person has not put away.
	const cards = can(locals.roles, 'push.manage')
		? visibleSetupCards(
				{
					pushKeys: status.keys,
					pushMode: setting.mode,
					formsInApp: formsInApp(env),
					emailsTried: sends.length > 0
				},
				mine.done
			)
		: [];
	return {
		// The worship rows this person may use (they were on /admin/worship).
		worship: worship.ai || worship.pco || worship.manage ? worship : null,
		// "I'm here" is on: the page offers the printable booth code.
		arrivals: arrivalsOn(env),
		// Booth links (/admin/setup/integrations): the way in, for the admins who switch them.
		booth: can(locals.roles, 'integrations.manage'),
		// For "What's switched on": two facts this load already computes.
		formsInApp: formsInApp(env),
		emailsTried: sends.length > 0,
		cards,
		search: {
			...index,
			ai,
			voice,
			canReindex: can(locals.roles, 'search.manage'),
			canSwitch: can(locals.roles, 'search.ai')
		},
		push: {
			keys: status.keys,
			mode: setting.mode,
			updatedBy: setting.updatedBy,
			updatedAt: setting.updatedAt,
			mine: setting.testPerson === person,
			canManage: can(locals.roles, 'push.manage')
		}
	};
};

export const actions: Actions = {
	// The worship rows: each action checks its own capability (worship.ai, worship.planning, worship.manage).
	...worshipSwitchActions,
	...fileActions,
	// Layout loads do not guard form actions, so each checks its own capability.
	reindex: async ({ locals, url }) => {
		requireCan(locals, 'search.manage', url);
		const r = await reindexAll(env.DB, todayIso());
		if (r.failed.length)
			return fail(500, { message: `These did not index: ${r.failed.join(', ')}.` });
		const { units } = await indexStatus(env.DB);
		return { message: `Done. ${units} things indexed.` };
	},
	ai: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.ai', url);
		const f = await request.formData();
		const feature = String(f.get('feature')) as AiFeature;
		if (!AI_FEATURES.includes(feature)) return fail(400, { message: 'No such switch.' });
		const on = f.get('on') === '1';
		await setAi(env.DB, feature, on, rota);
		return { message: on ? 'Switched on.' : 'Switched off.' };
	},
	// "Speak a search": the browser's own speech service fills the box; nothing reaches the hub.
	voice: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'search.ai', url);
		const on = (await request.formData()).get('on') === '1';
		await setVoice(env.DB, on, rota);
		return { message: on ? 'Speak a search switched on.' : 'Speak a search switched off.' };
	},
	// "Not now" on a Switching-it-on card: remembered per person, nothing is switched.
	setupAway: async ({ request, locals, url }) => {
		requireCan(locals, 'push.manage', url);
		const step = (await request.formData()).get('step');
		if (!isSetupCardId(step)) return fail(400, { message: 'That card is not on the list.' });
		await markStep(env.DB, personKey(locals), step);
		return { message: 'Put away.' };
	},
	// Notifications to phones: the Sheet's Setup stays read only; this switch lives in the hub.
	pushMode: async ({ locals, url, request }) => {
		const { rota } = requireCan(locals, 'push.manage', url);
		const mode = (await request.formData()).get('mode');
		if (!isPushMode(mode)) return fail(400, { message: 'Pick off, test or on.' });
		await setPushMode(env.DB, mode, personKey(locals), rota);
		await audit(env.DB, rota, 'push.mode', { mode });
		return {
			message:
				mode === 'off'
					? 'Notifications to phones are off.'
					: mode === 'test'
						? 'Test mode: only your own devices can be sent anything.'
						: 'Notifications to phones are on. People choose them in Settings.'
		};
	},
	pushTest: async ({ locals, url }) => {
		requireCan(locals, 'push.manage', url);
		const r = await sendTest({ db: env.DB, env }, personKey(locals));
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	},
	pushSamples: async ({ locals, url }) => {
		requireCan(locals, 'push.manage', url);
		// The signed-in admin's own devices only: the person never comes from the form.
		const r = await sendSamples({ db: env.DB, env }, personKey(locals));
		return r.ok ? { message: r.message } : fail(409, { message: r.message });
	}
};
