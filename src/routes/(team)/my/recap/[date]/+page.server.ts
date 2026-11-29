// "Your Sunday": the viewer's own part of one recap. Never anyone else's, and nothing about
// the team's faults, confirmations or checklists.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { myRecap } from '#lib/server/recap.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params, depends }) => {
	const { rota } = requireCan(locals, 'recap.own', url);
	depends('rota:data');
	const part = await myRecap(env.DB, rota, params.date);
	if (!part) error(404, 'There is no recap of your own for that day.');
	return { part };
};
