import { fail } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { isPushMode } from '#lib/push-rules.js';
import { setupData } from '#lib/server/admin-data.js';
import { audit } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { pushSetting, pushStatus, sendTest, setPushMode } from '#lib/server/push.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const person = personKey(locals);
	const [setup, setting, status] = await Promise.all([
		setupData(env.DB),
		pushSetting(env.DB),
		pushStatus(env.DB, env, person)
	]);
	return {
		...setup,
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

// Notifications to phones: the Sheet's Setup stays read only; this switch lives in the hub.
export const actions: Actions = {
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
