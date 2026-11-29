import { env } from 'cloudflare:workers';
import { dev } from '$app/env';
import { fail } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { setupData } from '#lib/server/admin-data.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { providersFor, type AiEnv } from '#lib/server/search/ai/providers.js';
import { AI_FEATURES, aiStates, setAi, type AiFeature } from '#lib/server/search/ai/settings.js';
import { indexStatus, reindexAll } from '#lib/server/search/refresh.js';
import type { Actions, PageServerLoad } from './$types';

const providers = () => providersFor(env as unknown as AiEnv, { dev });

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const [setup, index, ai] = await Promise.all([
		setupData(env.DB),
		indexStatus(env.DB),
		providers().then((p) => aiStates(env.DB, p))
	]);
	return {
		...setup,
		search: {
			...index,
			ai,
			canReindex: can(locals.roles, 'search.manage'),
			canSwitch: can(locals.roles, 'search.ai')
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
	}
};
