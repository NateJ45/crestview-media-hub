// The usual order: a fixed template per service, with this Sunday's team beside it.
// `?date=YYYY-MM-DD` (from the Full rota) shows another day's order and team instead, past or
// coming, read only: no live run is offered for it.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { ACTING_ROLE, can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { liveTeamDay, loadLivePage } from '#lib/server/live-page.js';
import { requireCan } from '#lib/server/guards.js';
import { emptyLiveState } from '#lib/live-run.js';
import { loadOrder, orderDay } from '#lib/server/team-order.js';
import { loadThisSunday } from '#lib/server/team-sundays.js';
import { childDay } from '#lib/server/child-day.js';
import type { PageServerLoad } from './$types';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	// A Creative person follows no booth order: a link to it (the Friday and Wednesday emails'
	// "Order of service") opens their Sunday brief, as This Sunday does.
	if (can(locals.roles, 'shoots.read') && !can(locals.roles, 'live.follow')) {
		const day = url.searchParams.get('date');
		redirect(303, `/my/this-sunday/brief${day ? `?date=${encodeURIComponent(day)}` : ''}`);
	}
	const today = todayIso();
	// A guardian looking at their child's hub: the order of the child's own days only, read only.
	const acting = locals.roles.includes(ACTING_ROLE);
	const wanted = url.searchParams.get('date') ?? '';
	const own = acting ? await childDay(env.DB, locals.rota!, wanted, today) : null;
	const { rota } = requireCan(locals, own ? 'team.enter' : 'live.follow', url);
	depends('rota:data', 'live:data');
	// The same day as This Sunday: today until every service is over, then the next Sunday.
	const from = await liveTeamDay(env.DB, today);
	const asked = own ?? wanted;
	if (own || (ISO_DAY.test(asked) && asked !== from)) {
		const team = await loadThisSunday(env.DB, rota, asked);
		// loadThisSunday finds the first day on or after the one asked; only that day counts.
		const exact = team.date === asked ? team : { ...team, date: asked, rows: [] };
		const order = await loadOrder(env.DB, rota, today, exact);
		// The planner's Word file is a worship document: not part of the acting view.
		const shown = own ? { ...order, blocking: null } : order;
		return { ...shown, picked: own && !wanted ? null : asked, live: emptyLiveState(), starts: [] };
	}
	// One step from here: the team and the document day start together, and the order and the
	// live state each chain onto what they need.
	const teamP = loadThisSunday(env.DB, rota, from);
	// A coming special service with no documents (a Saturday concert) does not hide Sunday's order.
	const orderTeamP = orderDay(env.DB, from, today).then((day) =>
		day === from ? teamP : loadThisSunday(env.DB, rota, day)
	);
	const [order, live] = await Promise.all([
		orderTeamP.then((orderTeam) => loadOrder(env.DB, rota, today, orderTeam)),
		teamP.then((team) => loadLivePage(env.DB, { rota, roles: locals.roles }, new Date(), { team }))
	]);
	return { ...order, ...live, picked: null as string | null };
};
