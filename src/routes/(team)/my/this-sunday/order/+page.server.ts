// The usual order: a fixed template per service, with this Sunday's team beside it.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { liveTeamDay, loadLivePage } from '#lib/server/live-page.js';
import { requireCan } from '#lib/server/guards.js';
import { loadOrder, orderDay } from '#lib/server/team-order.js';
import { loadThisSunday } from '#lib/server/team-sundays.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'live.follow', url);
	depends('rota:data', 'live:data');
	const today = todayIso();
	// The same day as This Sunday: today until every service is over, then the next Sunday.
	const from = await liveTeamDay(env.DB, today);
	const team = await loadThisSunday(env.DB, rota, from);
	// A coming special service with no documents (a Saturday concert) does not hide Sunday's order.
	const day = await orderDay(env.DB, from, today);
	const orderTeam = day === from ? team : await loadThisSunday(env.DB, rota, day);
	const [order, live] = await Promise.all([
		loadOrder(env.DB, rota, today, orderTeam),
		loadLivePage(env.DB, { rota, roles: locals.roles }, new Date(), { team })
	]);
	return { ...order, ...live };
};
