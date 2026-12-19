// The booth TV (docs/REFERENCE.md "Booth TV", DESIGN.md "Booth TV"): a full-screen, signed-in wall screen
// for the booth. Outside the (team) frame on purpose: no sidebar, no tab bar, no buttons that
// change anything. It needs `booth.status` (the AV team, leaders, admins) and `live.follow`
// (it reads the same /live/state the live screens poll). The crew comes through `tvCrew`, which
// keeps first names and jobs only.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { liveState } from '#lib/server/live-view.js';
import { liveTeamDay } from '#lib/server/live-page.js';
import { loadThisSunday } from '#lib/server/team-sundays.js';
import { tvCrew, tvOrders } from '#lib/booth-tv.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { dayServices } from '#lib/day-services.js';
import { arrivalsOnDate } from '#lib/server/arrivals.js';
import { getMeta, servicesInRange } from '#lib/server/db.js';
import { loadOrder } from '#lib/server/team-order.js';
import { orderViews } from '#lib/server/service-page/order.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import type { PageServerLoad } from './$types';

export const prerender = false;

export const load: PageServerLoad = async ({ locals, url, depends, setHeaders }) => {
	requireCan(locals, 'booth.status', url);
	requireCan(locals, 'live.follow', url);
	depends('live:data', 'rota:data');
	setHeaders({ 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' });
	const now = new Date();
	const viewer = { rota: locals.rota, roles: locals.roles };
	const [live, day] = await Promise.all([
		liveState(env.DB, viewer, now),
		liveTeamDay(env.DB, todayIso(), now)
	]);
	// No awayNames: a TV in a room shows nobody's away dates.
	const team = await loadThisSunday(env.DB, locals.rota ?? '', day);
	const date = team.date;
	const today = todayIso();
	const [arrivals, rows, meta, order] = await Promise.all([
		arrivalsOn(env) && date === today ? arrivalsOnDate(env.DB, today) : null,
		date ? servicesInRange(env.DB, date, date) : [],
		getMeta(env.DB),
		// While live run is shelved there is no run to follow: the screen lists the order.
		sundayShelved('live-run') && date ? loadOrder(env.DB, '', today, team) : null
	]);
	const arrived = arrivals ? new Set(arrivals.map((a) => a.person)) : null;
	return {
		live,
		crew: tvCrew(team, arrived),
		counting: !!arrivals,
		orders:
			order && date
				? tvOrders(
						dayServices(rows, meta?.setup),
						await orderViews(env.DB, order, team, { rows, date })
					)
				: null
	};
};
