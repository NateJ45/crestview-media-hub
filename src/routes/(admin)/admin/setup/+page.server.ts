import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { isPushMode } from '#lib/push-rules.js';
import { setupData } from '#lib/server/admin-data.js';
import { audit, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { pushSetting, pushStatus, sendTest, setPushMode } from '#lib/server/push.js';
import { providersFor, type AiEnv } from '#lib/server/search/ai/providers.js';
import { AI_FEATURES, aiStates, setAi, type AiFeature } from '#lib/server/search/ai/settings.js';
import { indexStatus, reindexAll } from '#lib/server/search/refresh.js';
import type { Actions, PageServerLoad } from './$types';

const providers = () => providersFor(env as unknown as AiEnv, { dev });

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const person = personKey(locals);
	const [setup, index, ai, setting, status] = await Promise.all([
		setupData(env.DB),
		indexStatus(env.DB),
		providers().then((p) => aiStates(env.DB, p)),
		pushSetting(env.DB),
		pushStatus(env.DB, env, person)
	]);
	return {
		...setup,
		search: {
			...index,
			ai,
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
	}
};
