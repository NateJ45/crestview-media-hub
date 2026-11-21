// This Sunday: the whole team for the next service day, both services.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadThisSunday } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	return { team: await loadThisSunday(env.DB, locals.rota!, todayIso()) };
};
