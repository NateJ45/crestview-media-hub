import { env } from 'cloudflare:workers';
import { scheduleData } from '#lib/server/admin-data.js';
import { editActions } from '#lib/server/admin-route.js';
import { todayIso } from '#lib/server/db.js';
import { syncFromSheet } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return scheduleData(env.DB, todayIso());
};

export const actions = editActions(['slot', 'note', 'standby', 'learning', 'away'], (rota) => ({
	env,
	db: env.DB,
	refresh: () => syncFromSheet(env, { who: rota })
}));
