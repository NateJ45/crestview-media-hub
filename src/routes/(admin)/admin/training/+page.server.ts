import { env } from 'cloudflare:workers';
import { trainingData } from '#lib/server/admin-data.js';
import { editActions } from '#lib/server/admin-route.js';
import { syncFromSheet } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return trainingData(env.DB);
};

export const actions = editActions(['training'], (rota) => ({
	env,
	db: env.DB,
	refresh: () => syncFromSheet(env, { who: rota })
}));
