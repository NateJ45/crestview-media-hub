// This Sunday: the whole team for the next service day, both services, and that Sunday's
// worship documents (orders of worship, blocking chart) when they have come in.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadThisSunday } from '#lib/server/team-sundays.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('rota:data');
	const team = await loadThisSunday(env.DB, locals.rota!, todayIso());
	return { team, worship: team.date ? await worshipWeek(env.DB, team.date) : null };
};
