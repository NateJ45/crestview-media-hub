import { env } from 'cloudflare:workers';
import { scheduleData } from '#lib/server/admin-data.js';
import { editActions } from '#lib/server/admin-route.js';
import { todayIso } from '#lib/server/db.js';
import { requestPull } from '#lib/server/sync.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { supervisionFor } from '#lib/server/minors.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	const today = todayIso();
	const [schedule, supervision] = await Promise.all([
		scheduleData(env.DB, today),
		// "Check supervision" prompts (minors.read only).
		can(locals.roles, 'minors.read') ? supervisionFor(env.DB, today) : []
	]);
	return { ...schedule, supervision };
};

export const actions = editActions(['slot', 'note', 'standby', 'learning', 'away'], (rota) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room (a real snapshot takes 10 to 20 s); the page shows
	// the saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
}));
