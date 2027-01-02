// The service page's one load (docs/SERVICE-PAGE-PLAN.md section 3): the header and every part for
// one date, started together. A part for a later slice is null, so its tab is not drawn. The load
// reads only `params.date`: tabs and choices are read in the page (`viewParam`), so changing a tab
// never goes to the server. The rows, the neighbouring dates and the series start at once; the
// People part chains onto the rows.
import { can, type AnyRole } from '#lib/capabilities.js';
import { seriesFor } from '#lib/prep.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import {
	MANY_WEEKS_HREF,
	livePath,
	type LiveLink,
	dayTitle,
	yourTeams,
	PAGE_TEAM_IDS,
	type ChoirPart,
	type ServiceHeader,
	type ServicePageData
} from '#lib/service-page.js';
import { addDays, servicesInRange, sundaysFor } from '../db.js';
import { listSeries } from '../prep.js';
import type { ServiceDay, ServiceViewer } from './context.js';
import { filesPart } from './files.js';
import { shootsPart } from './shoots.js';
import { orderPart } from './order.js';
import { leadPart } from './lead.js';
import { choirPart } from './choir.js';
import { ensureBandDay, loadPeople } from './people.js';
import { rosterName } from '../own-place.js';
import { isGuestKey } from '#lib/worship-access.js';
import { leadTeams, type LeadPart } from '#lib/service-lead.js';
import { timesPart } from './times.js';
import { loadYourPart } from './your-part.js';
import { streamed } from '../stream.js';
import { seatTeams } from '../team-part.js';
import { currentRun } from '../live.js';
import { reachesAll } from '#lib/team-reach.js';
import { seesHistory } from './history.js';

/** How far the header's calendar reaches either side of the date, in days. */
const CALENDAR_DAYS = 370;

/** The service dates around this one, for the dots in the header's calendar. */
export async function daysAround(db: D1Database, date: string): Promise<string[]> {
	const { results } = await db
		.prepare(
			`SELECT DISTINCT substr(date, 1, 10) AS day FROM services
			 WHERE date >= ? AND date < ? ORDER BY day`
		)
		.bind(addDays(date, -CALENDAR_DAYS), addDays(date, CALENDAR_DAYS + 1))
		.all<{ day: string }>();
	return results.map((r) => r.day);
}

async function neighbour(
	db: D1Database,
	date: string,
	dir: 'before' | 'after'
): Promise<string | null> {
	const row = await db
		.prepare(
			dir === 'before'
				? `SELECT date FROM services WHERE date < ? ORDER BY date DESC LIMIT 1`
				: `SELECT date FROM services WHERE date > ? ORDER BY date ASC LIMIT 1`
		)
		.bind(date)
		.first<{ date: string }>();
	return row?.date.slice(0, 10) ?? null;
}

/** The next date (after this one) the person has a job on, for "You are next on ...". */
async function nextOn(db: D1Database, rota: string, date: string): Promise<string | null> {
	if (!rota) return null;
	const mine = await sundaysFor(db, rota, addDays(date, 1), 6);
	return mine.find((s) => s.jobs.length > 0 && !s.away)?.service.date.slice(0, 10) ?? null;
}

/**
 * The way to the live page: "Live now" for anyone who can follow a run that is live on this date
 * (the booth and the worship team), "Go live" for a caller on the day itself. Nothing while the
 * live run is shelved, for a guardian, and for a date that has neither.
 */
export async function liveLinkFor(
	db: D1Database,
	viewer: ServiceViewer,
	date: string,
	today: string,
	now = new Date()
): Promise<LiveLink | null> {
	const roles = viewer.roles as AnyRole[];
	if (sundayShelved('live-run') || viewer.acting || !can(roles, 'live.follow')) return null;
	const run = await currentRun(db, now).catch(() => null);
	if (run?.state === 'live' && run.date.slice(0, 10) === date)
		return { href: livePath(date), words: 'Live now' };
	if (date === today && can(roles, 'live.call')) return { href: livePath(date), words: 'Go live' };
	return null;
}

/**
 * One date's leader part by itself, for Many weeks' fill panel: the same function, so who may fill
 * what is decided in one place. Null for anyone who leads nothing, on a past date, or while acting.
 */
export async function leadOn(
	db: D1Database,
	viewer: ServiceViewer,
	date: string,
	today: string
): Promise<LeadPart | null> {
	const teams = leadTeams(viewer.roles as AnyRole[], true);
	if (!(teams.length || seatTeams(viewer.roles).length) || viewer.acting || date < today)
		return null;
	// A band leader's look makes the date's band places, as opening its page does.
	const [rows] = await Promise.all([
		servicesInRange(db, date, date),
		teams.includes('band') ? ensureBandDay(db, date, today, viewer) : null
	]);
	return leadPart(db, viewer, { date, today, rows, team: null });
}

export async function loadServicePage(
	db: D1Database,
	asked: ServiceViewer,
	date: string,
	today: string,
	opts: { arrivals?: boolean; bandSalt?: string } = {}
): Promise<ServicePageData> {
	// Off the rota the name is only what someone typed: "you" is their own Roster row, or nobody.
	const viewer = isGuestKey(asked.person)
		? { ...asked, rota: await rosterName(db, asked.person) }
		: asked;
	const roles = viewer.roles as AnyRole[];
	const rowsP = servicesInRange(db, date, date);
	const seriesP = can(roles, 'prep.read') ? listSeries(db).catch(() => []) : Promise.resolve([]);
	const aroundP = Promise.all([neighbour(db, date, 'before'), neighbour(db, date, 'after')]);
	// The band's services for the date exist for everyone, not only after a leader opens the desk.
	// Beside the rota rows, which it neither reads nor changes: one wait, not three.
	const [rows] = await Promise.all([rowsP, ensureBandDay(db, date, today, viewer)]);
	const team = PAGE_TEAM_IDS.find((t) => yourTeams(roles, []).has(t)) ?? null;
	const day: ServiceDay = { date, today, rows, team };
	// Your part reads the person's own rows beside everything else and never holds the page up.
	const yours = streamed(() => loadYourPart(db, viewer, day, opts), null);
	const peopleP = loadPeople(db, viewer, day);
	const [peopleRead, series, order, times, files, shoots, live, days, [prev, next], nextDate] =
		await Promise.all([
			peopleP,
			seriesP,
			orderPart(db, viewer, day),
			timesPart(db, viewer, day, { bandSalt: opts.bandSalt }),
			filesPart(db, viewer, day, seriesP),
			shootsPart(db, viewer, day),
			liveLinkFor(db, viewer, date, today),
			// A guardian opens only their child's own days, so the calendar offers them none.
			viewer.acting ? [] : daysAround(db, date),
			aroundP,
			// Only for someone with no job here, and it starts as soon as that is known.
			peopleP.then(({ you }) => (you.length ? null : nextOn(db, viewer.rota, date)))
		]);
	const { people, you } = peopleRead;
	// The leader part starts now and streams: null for anyone who leads nothing, so it is never in
	// their data. A failure leaves the page as a plain read (`streamed`).
	const lead =
		(leadTeams(roles, true).length || seatTeams(roles).length) && !viewer.acting && date >= today
			? streamed(() => leadPart(db, viewer, day), null)
			: null;
	// The choir's answers (choir.manage, a Sunday not yet past) stream too: null for anyone else.
	const choir =
		can(roles, 'choir.manage') && !viewer.acting && date >= today
			? streamed<ChoirPart | null | 'lost'>(
					() => choirPart(db, viewer, date, today, opts.bandSalt ?? ''),
					'lost'
				)
			: null;
	// A day can hold two specials: the line under the date says both.
	const specials = rows.filter((r) => r.special && r.note).map((r) => r.note);
	const line = specials.join(' and ') || (seriesFor(series, date)?.title ?? '');
	const header: ServiceHeader = {
		date,
		title: dayTitle(date),
		line,
		prev,
		next,
		days,
		you: you.slice(0, 2),
		youMore: Math.max(0, you.length - 2),
		nextOn: nextDate,
		member: !!viewer.rota && !isGuestKey(viewer.person),
		...(viewer.acting ? { acting: true as const } : {})
	};
	return {
		date,
		today,
		header,
		empty: !rows.length && !people.events.length && !shoots?.list.length,
		back: { href: MANY_WEEKS_HREF, label: 'Services' },
		live,
		people,
		order,
		times,
		files,
		shoots,
		lead,
		choir,
		yours,
		mayMake: !viewer.acting && reachesAll(roles, 'services.edit'),
		history: !viewer.acting && seesHistory(roles)
	};
}
