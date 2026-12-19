// The live page of one service date (docs/SERVICE-PAGE-PLAN.md "Go live"): the booth's boards, the
// run strip, the pre-flight and the call controls. It is what the This Sunday page was, with the day
// named in the address; who is on, the order and the times are the service page's own tabs. For
// `live.follow` (the booth and the worship team); a guardian sees only the child's own days.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { addDays, servicesInRange, todayIso } from '#lib/server/db.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import { bandSetlistFor } from '#lib/server/band-this-sunday.js';
import { orderDay } from '#lib/server/team-order.js';
import { dayOrders } from '#lib/server/service-page/order.js';
import { personKey } from '#lib/server/person-key.js';
import { helpFor } from '#lib/server/help-links.js';
import { loadJobGuides } from '#lib/server/job-guide.js';
import { listPages } from '#lib/server/wiki.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { hereState } from '#lib/server/arrivals.js';
import { dueUpkeep } from '#lib/server/gear-upkeep.js';
import { requireCan } from '#lib/server/guards.js';
import { ACTING_ROLE, can } from '#lib/capabilities.js';
import { isServiceDate } from '#lib/service-page.js';
import { loadServiceDays } from '#lib/server/live-board.js';
import { loadLivePage } from '#lib/server/live-page.js';
import { crewLinksFor, viewerOf } from '#lib/server/chat.js';
import { childDay } from '#lib/server/child-day.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params, depends, url }) => {
	if (!isServiceDate(params.date)) error(404, 'Not found');
	const today = todayIso();
	// A guardian looking at their child's hub: the child's own days only (child-day.ts).
	const acting = locals.roles.includes(ACTING_ROLE);
	if (acting && (await childDay(env.DB, locals.rota!, params.date, today)) !== params.date)
		error(404, 'Not found');
	const { rota } = requireCan(locals, acting ? 'team.enter' : 'live.follow', url);
	depends('rota:data', 'live:data');
	const viewer = { rota, roles: locals.roles };
	const from = params.date;
	// Each read starts as soon as what it needs is known (docs/PERFORMANCE.md).
	const mineP = loadMySundays(env.DB, locals.rota!, today);
	const ordersP = servicesInRange(env.DB, from, from).then((rows) =>
		dayOrders(
			env.DB,
			{ roles: locals.roles, rota: rota ?? '', person: personKey(locals), acting },
			{ rows, date: from, today }
		)
	);
	const hereP = arrivalsOn(env) ? hereState(env.DB, rota).catch(() => null) : null;
	const upkeepP = can(locals.roles, 'gear.read') ? dueUpkeep(env.DB, today) : null;
	const crewP = crewLinksFor(env.DB, viewerOf(locals));
	// Who is away by name is for rota.read only; everyone else's page data carries a count.
	const teamP = loadThisSunday(env.DB, locals.rota!, from, {
		awayNames: can(locals.roles, 'rota.read')
	}).then((team) =>
		// loadThisSunday finds the first day on or after the one asked; only that day counts.
		team.date?.slice(0, 10) === from ? team : { ...team, date: null, rows: [], cover: null }
	);
	const docDayP = orderDay(env.DB, from, today);
	const daysP = teamP.then((team) => loadServiceDays(env.DB, team));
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
		([team, mine]) => !!mine.next && !!team.date && mine.next.date.slice(0, 10) === from
	);
	const pagesP = yoursP.then((yours) =>
		yours && can(locals.roles, 'guides.read') ? listPages(env.DB).catch(() => null) : null
	);
	const guidesP = Promise.all([yoursP, mineP, pagesP]).then(([yours, mine, pages]) =>
		yours ? loadJobGuides(env.DB, mine.next!.jobs, pages).catch(() => []) : []
	);
	const helpP = Promise.all([yoursP, mineP, pagesP, guidesP]).then(
		([yours, mine, pages, guides]) =>
			yours
				? helpFor(
						env.DB,
						mine.next!.jobs.map((j) => j.tone),
						{
							pages: pages ?? undefined,
							exclude: guides.flatMap((g) => (g.guide ? [g.guide.slug] : []))
						}
					)
				: []
	);
	const bandP = teamP.then((team) => bandSetlistFor(env.DB, team.date));
	const [
		team,
		mine,
		days,
		orders,
		here,
		live,
		sunday,
		worship,
		yours,
		help,
		crew,
		upkeep,
		guides,
		band
	] = await Promise.all([
		teamP,
		mineP,
		daysP,
		ordersP,
		hereP,
		liveP,
		sundayP,
		worshipP,
		yoursP,
		helpP,
		crewP,
		upkeepP,
		guidesP,
		bandP
	]);
	return {
		date: from,
		here,
		help: acting ? [] : help,
		jobGuides: guides,
		band,
		myJobs: yours ? mine.next!.jobs : [],
		crew: crew.filter((c) => c.date === team.date?.slice(0, 10)),
		upkeepDue: upkeep ? upkeep.length : 0,
		// The booth lamps say how the booth is now: only worth showing on the day and the day before.
		boothSoon: !!team.date && team.date.slice(0, 10) <= addDays(today, 1),
		team,
		day: days.day,
		...live,
		worship: acting ? null : worship,
		orders,
		sundayAfter: sunday,
		ready: yours ? mine.ready : null,
		mineId: yours ? mine.next!.id : null
	};
};
