// This Sunday: how your job works first (the job's words, tips and its guide, for a job you
// hold that day), that Sunday's worship documents (orders of worship, blocking chart) when they
// have come in, then the whole team for the day, both services.
import { env } from 'cloudflare:workers';
import { slotTeam } from '#lib/rota-teams.js';
import { redirect } from '@sveltejs/kit';
import { inCreativeWorkspace } from '#lib/server/nav-team.js';
import { personKey } from '#lib/server/person-key.js';
import { addDays, servicesInRange, sundaysFor, todayIso } from '#lib/server/db.js';
import { loadMySundays, loadThisSunday } from '#lib/server/team-sundays.js';
import { worshipWeek } from '#lib/server/worship-docs.js';
import { bandSetlistFor } from '#lib/server/band-this-sunday.js';
import { orderDay, regularDayAfter } from '#lib/server/team-order.js';
import { getUsualOrders } from '#lib/server/order-docs.js';
import { helpFor } from '#lib/server/help-links.js';
import { loadJobGuides } from '#lib/server/job-guide.js';
import { listPages } from '#lib/server/wiki.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { hereState } from '#lib/server/arrivals.js';
import { dueUpkeep } from '#lib/server/gear-upkeep.js';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { loadServiceDays } from '#lib/server/live-board.js';
import { liveTeamDay, loadLivePage } from '#lib/server/live-page.js';
import { crewLinksFor, viewerOf } from '#lib/server/chat.js';
import { ACTING_ROLE } from '#lib/capabilities.js';
import { childDay } from '#lib/server/child-day.js';
import type { PageServerLoad } from './$types';

/** A booth job of the person's own on their next rota row. */
async function onBooth(rota: string | null | undefined): Promise<boolean> {
	if (!rota) return false;
	const [next] = await sundaysFor(env.DB, rota, todayIso(), 1);
	return !!next?.jobs.some((j) => slotTeam(j) === 'av');
}

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	// A Creative person's This Sunday is the Sunday brief: always without the booth's capability,
	// and by default in the Creative workspace (`?view=booth` opens the booth's page).
	if (
		can(locals.roles, 'shoots.read') &&
		(!can(locals.roles, 'live.follow') ||
			(!url.searchParams.has('view') &&
				!url.searchParams.has('day') &&
				(await inCreativeWorkspace(
					env.DB,
					{ roles: locals.roles, person: personKey(locals) },
					'/my/this-sunday'
				)) &&
				// Never take the booth page from someone on a booth job that day.
				!(await onBooth(locals.rota))))
	) {
		const asked = url.searchParams.get('date');
		redirect(303, `/my/this-sunday/brief${asked ? `?date=${encodeURIComponent(asked)}` : ''}`);
	}
	const today = todayIso();
	// A guardian looking at their child's hub: the child's own days only (child-day.ts).
	const acting = locals.roles.includes(ACTING_ROLE);
	const wanted = url.searchParams.get('date') ?? '';
	const own = acting ? await childDay(env.DB, locals.rota!, wanted, today) : null;
	const { rota } = requireCan(locals, own ? 'team.enter' : 'live.follow', url);
	depends('rota:data', 'live:data');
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
	const toSunday = !acting && !!ahead && url.searchParams.get('day') === 'sunday';
	// `?date=` (the ways in on My Sundays' ticket) opens that later day's team instead.
	const asked = url.searchParams.get('date') ?? '';
	// Only when a service comes before it: the day the page opens on anyway is not "ahead".
	const picked = own
		? wanted && own > day
			? own
			: null
		: /^\d{4}-\d{2}-\d{2}$/.test(asked) &&
			  asked > day &&
			  (await servicesInRange(env.DB, day, addDays(asked, -1))).length > 0
			? asked
			: null;
	const from = own ?? picked ?? (toSunday ? ahead.regular : day);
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
	// The guide list is read once, only for someone with a job that day, and serves both the
	// guide read in place and the help links.
	const pagesP = yoursP.then((yours) =>
		yours && can(locals.roles, 'guides.read') ? listPages(env.DB).catch(() => null) : null
	);
	// "How your job works": the job's words, tips and guide, only for the viewer's own jobs.
	const guidesP = Promise.all([yoursP, mineP, pagesP]).then(([yours, mine, pages]) =>
		yours ? loadJobGuides(env.DB, mine.next!.jobs, pages).catch(() => []) : []
	);
	// "More help": the help cards and the other guides for the job (the guide read in place is
	// left out, so nothing is listed twice).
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
	// The band's songs for that day (titles and keys), only while bandRota is on and a list exists.
	const bandP = teamP.then((team) => bandSetlistFor(env.DB, team.date));
	const [
		team,
		mine,
		days,
		usual,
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
		usualP,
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
	const upkeepDue = upkeep ? upkeep.length : 0;
	return {
		here,
		// Help cards and the worship documents sit behind capabilities the acting view lacks.
		help: own ? [] : help,
		// How your job works: one entry per job you hold that day (two at most).
		jobGuides: guides,
		// The band's setlist for the day, read only (empty while the band rota is off).
		band,
		// Your own jobs that day with their times, for the lead card (arrive by, room).
		myJobs: yours ? mine.next!.jobs : [],
		crew: crew.filter((c) => c.date === team.date?.slice(0, 10)),
		upkeepDue,
		// The booth lamps say how the booth is now: only worth showing on the day and the day before.
		boothSoon: !!team.date && team.date.slice(0, 10) <= addDays(today, 1),
		picked,
		// Not on this one but on a later one: say so, with the way there.
		myNext:
			!yours && mine.next && team.date && mine.next.date > team.date
				? { date: mine.next.date.slice(0, 10), roles: mine.next.jobs.map((j) => j.role) }
				: null,
		team,
		day: days.day,
		...live,
		worship: own ? null : worship,
		usual,
		// A special service comes first: the Sunday after it, whose documents the aside shows.
		sundayAfter: sunday,
		ready: yours ? mine.ready : null,
		mineId: yours ? mine.next!.id : null,
		// Today's services are over and this is the next Sunday: the recap of today stays one tap away.
		afterToday: !picked && day !== today ? today : null,
		// The usual Sunday after the special service on screen, for its big button.
		nextSunday: ahead && !toSunday && !picked && !own ? ahead.regular : null,
		// Viewing that Sunday: the special service that comes first, for the way back.
		specialFirst: toSunday ? ahead.special : null
	};
};
