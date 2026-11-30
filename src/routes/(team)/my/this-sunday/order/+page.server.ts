// The usual order: a fixed template per service, with this Sunday's team beside it.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadLivePage } from '#lib/server/live-page.js';
import { requireCan } from '#lib/server/guards.js';
import { loadOrder } from '#lib/server/team-order.js';
import { currentTeamDay, loadThisSunday } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'live.follow', url);
	depends('rota:data', 'live:data');
	const today = todayIso();
	// The same day as This Sunday: today until every service is over, then the next Sunday.
	const team = await loadThisSunday(env.DB, rota, await currentTeamDay(env.DB, today));
	const [order, live] = await Promise.all([
		loadOrder(env.DB, rota, today, team),
		loadLivePage(env.DB, { rota, roles: locals.roles }, new Date(), { team })
	]);
	return { ...order, ...live };
};
