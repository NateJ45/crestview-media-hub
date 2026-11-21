// The public home: where the team needs people (counts per job, never names).
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadOpenRoles } from '#lib/server/public-sunday.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends }) => {
	depends('rota:data');
	return { roles: await loadOpenRoles(env.DB, todayIso()) };
};
