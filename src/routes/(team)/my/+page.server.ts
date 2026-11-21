// My Sundays: the get-ready card for the next Sunday with a job, everything coming up,
// and the whole team for the next service day.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	const today = todayIso();
	const [sundays, team] = await Promise.all([
		loadMySundays(env.DB, locals.rota!, today),
		loadThisSunday(env.DB, locals.rota!, today)
	]);
	return { today, sundays, team };
};
