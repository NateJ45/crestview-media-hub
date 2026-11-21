// My Sundays: the get-ready card for the next Sunday with a job, then everything coming up.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadMySundays } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	return { sundays: await loadMySundays(env.DB, locals.rota!, todayIso()) };
};
