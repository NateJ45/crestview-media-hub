// Everyone on the rota, each linking to their own page, with how far along each job they are.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { peopleList } from '#lib/server/people-profile.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	return { people: await peopleList(env.DB) };
};
