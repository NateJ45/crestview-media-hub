// This Sunday: the whole team for the next service day, both services, and that Sunday's
// worship documents (orders of worship, blocking chart) when they have come in.
import { env } from 'cloudflare:workers';
import { todayIso } from '#lib/server/db.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import { orderDay, regularDayAfter } from '#lib/server/team-order.js';
import { getUsualOrders } from '#lib/server/order-docs.js';
import { helpFor } from '#lib/server/help-links.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { hereState } from '#lib/server/arrivals.js';
import { requireCan } from '#lib/server/guards.js';
import { loadServiceDays } from '#lib/server/live-board.js';
import { liveTeamDay, loadLivePage } from '#lib/server/live-page.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'live.follow', url);
	depends('rota:data', 'live:data');
	const today = todayIso();
	// Once every service today is over (packed down) the page moves on to the next Sunday.
	const day = await liveTeamDay(env.DB, today);
	// A special service (a Saturday concert) comes first: "Go to Sunday's team" opens the usual
	// Sunday after it with ?day=sunday, and that view keeps a way back.
	const ahead = await regularDayAfter(env.DB, day);
	const toSunday = !!ahead && url.searchParams.get('day') === 'sunday';
	const from = toSunday ? ahead.regular : day;
	const [team, mine] = await Promise.all([
		loadThisSunday(env.DB, locals.rota!, from),
		// Your own checklist progress for the aside's ring (only when this is your next Sunday).
		loadMySundays(env.DB, locals.rota!, today)
	]);
	const yours = !!mine.next && mine.next.date === team.date;
	const viewer = { rota, roles: locals.roles };
	// The day's boards load once and serve the page and the "Call the service" buttons.
	const days = await loadServiceDays(env.DB, team);
	// The documents are Sunday's even while a special service (a concert) comes first.
	const docDay = team.date ? await orderDay(env.DB, from, today) : null;
	const sunday = docDay && docDay !== from ? docDay : null;
	const [live, worship, usual] = await Promise.all([
		loadLivePage(env.DB, viewer, new Date(), { team, days }),
		team.date ? worshipWeek(env.DB, sunday ?? team.date) : Promise.resolve(null),
		// The usual order (published copy over the code order) for the schedule strip.
		getUsualOrders(env.DB)
	]);
	// "Help for this job": only for the viewer's own job on this Sunday.
	const help = yours
		? await helpFor(
				env.DB,
				mine.next!.jobs.map((j) => j.tone)
			)
		: [];
	return {
		here: arrivalsOn(env) ? await hereState(env.DB, rota).catch(() => null) : null,
		help,
		team,
		day: days.day,
		...live,
		worship,
		usual,
		// A special service comes first: the Sunday after it, whose documents the aside shows.
		sundayAfter: sunday,
		ready: yours ? mine.ready : null,
		mineId: yours ? mine.next!.id : null,
		// Today's services are over and this is the next Sunday: the recap of today stays one tap away.
		afterToday: day !== today ? today : null,
		// The usual Sunday after the special service on screen, for its big button.
		nextSunday: ahead && !toSunday ? ahead.regular : null,
		// Viewing that Sunday: the special service that comes first, for the way back.
		specialFirst: toSunday ? ahead.special : null
	};
};
