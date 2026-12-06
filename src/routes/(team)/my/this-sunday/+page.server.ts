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
import { dueUpkeep } from '#lib/server/gear-upkeep.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { loadServiceDays } from '#lib/server/live-board.js';
import { liveTeamDay, loadLivePage } from '#lib/server/live-page.js';
import { crewLinksFor, viewerOf } from '#lib/server/chat.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'live.follow', url);
	depends('rota:data', 'live:data');
	const today = todayIso();
	const viewer = { rota, roles: locals.roles };
	// Each read starts as soon as what it needs is known (docs/PERFORMANCE.md); the only true
	// chain is the day, then its team, then the day's boards.
	// Your own checklist progress for the aside's ring (only when this is your next Sunday).
	const mineP = loadMySundays(env.DB, locals.rota!, today);
	// The usual order (published copy over the code order) for the schedule strip.
	const usualP = getUsualOrders(env.DB);
	const hereP = arrivalsOn(env) ? hereState(env.DB, rota).catch(() => null) : null;
	// Once every service today is over (packed down) the page moves on to the next Sunday.
	const dayP = liveTeamDay(env.DB, today);
	// A special service (a Saturday concert) comes first: "Go to Sunday's team" opens the usual
	// Sunday after it with ?day=sunday, and that view keeps a way back.
	const aheadP = dayP.then((day) => regularDayAfter(env.DB, day));
	// Gear upkeep that has come round: a count for the pre-flight's quiet link (gear.read only).
	const upkeepP = can(locals.roles, 'gear.read') ? dueUpkeep(env.DB, today) : null;
	// The crew rooms of the day on screen (team chat step 3): empty while teamChat is off.
	const crewP = crewLinksFor(env.DB, viewerOf(locals));
	const [day, ahead] = await Promise.all([dayP, aheadP]);
	const toSunday = !!ahead && url.searchParams.get('day') === 'sunday';
	const from = toSunday ? ahead.regular : day;
	// Who is away by name is for rota.read only; everyone else's page data carries a count.
	const teamP = loadThisSunday(env.DB, locals.rota!, from, {
		awayNames: can(locals.roles, 'rota.read')
	});
	// The documents are Sunday's even while a special service (a concert) comes first.
	const docDayP = orderDay(env.DB, from, today);
	// The day's boards load once and serve the page and the "Call the service" buttons.
	const daysP = teamP.then((team) => loadServiceDays(env.DB, team));
	// Each of these chains onto exactly what it needs, so nothing waits for a read it does not
	// use: the live state needs the team and its boards, the documents the team and the document
	// day, the job help the team and your own Sundays.
	const liveP = Promise.all([teamP, daysP]).then(([team, days]) =>
		loadLivePage(env.DB, viewer, new Date(), { team, days })
	);
	const sundayP = Promise.all([teamP, docDayP]).then(([team, docDay]) =>
		team.date && docDay && docDay !== from ? docDay : null
	);
	const worshipP = Promise.all([teamP, sundayP]).then(([team, sunday]) =>
		team.date ? worshipWeek(env.DB, sunday ?? team.date) : null
	);
	const yoursP = Promise.all([teamP, mineP]).then(
		([team, mine]) => !!mine.next && mine.next.date === team.date
	);
	// "Help for this job": only for the viewer's own job on this Sunday.
	const helpP = Promise.all([yoursP, mineP]).then(([yours, mine]) =>
		yours
			? helpFor(
					env.DB,
					mine.next!.jobs.map((j) => j.tone)
				)
			: []
	);
	const [team, mine, days, usual, here, live, sunday, worship, yours, help, crew, upkeep] =
		await Promise.all([
			teamP,
			mineP,
			daysP,
			usualP,
			hereP,
			liveP,
			sundayP,
			worshipP,
			yoursP,
			helpP,
			crewP,
			upkeepP
		]);
	const upkeepDue = upkeep ? upkeep.length : 0;
	return {
		here,
		help,
		crew: crew.filter((c) => c.date === team.date?.slice(0, 10)),
		upkeepDue,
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
