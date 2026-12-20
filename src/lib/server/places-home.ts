// Home (`/my`) for someone on none of the AV, Creative or band rotas who is in a team added in the
// hub (docs/TEAMS-AS-DATA-AUDIT.md "Seating someone on no rota"): the same calm page with their own
// places on that team's dates and nothing else. No away dates, open places, events, choir, band,
// cover, learning or news: those belong to a rota or have their own page in the menu. It returns the
// same shape as the volunteers' load, so the page draws both.
import { todayIso } from './db.js';
import { currentTeamDay } from './team-sundays.js';
import { myTeamCards } from './team-part.js';
import { homeNeeds } from './rail.js';
import { personKey } from './person-key.js';
import { rosterName } from './own-place.js';
import { helloFor } from '#lib/home/greeting.js';
import { workLanding } from '#lib/landing.js';
import { can } from '#lib/capabilities.js';

/** The page their other work opens on, when the menu has no place for it. */
const WORK: Record<string, string> = {
	'/admin/staff': 'Church overview',
	'/worship-team': 'Worship',
	'/my/social': 'Social',
	'/admin/content': 'Website and words'
};

export async function placesHome(db: D1Database, locals: App.Locals, now = new Date()) {
	const today = todayIso(now);
	const rota = await rosterName(db, personKey(locals));
	const [cards, from, needs] = await Promise.all([
		can(locals.roles, 'service.read') ? myTeamCards(db, rota, today, now) : [],
		currentTeamDay(db, today, now),
		homeNeeds(locals, db, { key: personKey(locals), roles: locals.roles }, today)
	]);
	const work = workLanding(locals.roles).split('?')[0];
	const shown = rota || locals.rota || '';
	return {
		today,
		from,
		hello: helloFor(now),
		name: shown.trim().split(/\s+/)[0] ?? '',
		cards,
		handed: [],
		band: [],
		choir: null,
		requests: [],
		cover: {},
		openJobs: [],
		events: [],
		coordinators: '',
		awayMonth: null,
		shoots: [],
		// What a tab still on the build before 2026-12-19 reads, so a deploy under an open tab never breaks
		// it. Goes with the next change here.
		awayHref: '',
		awayItems: [] as string[],
		away: [] as never[],
		needs,
		more: [],
		fresh: WORK[work] ? { href: work, title: WORK[work], meta: 'Your other page' } : null
	};
}
