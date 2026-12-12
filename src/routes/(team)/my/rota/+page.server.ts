// The full rota: every service from the church's today on (the next year), or the year before
// it (?when=past, newest first, for looking back), the whole team, read only, for anyone in
// the signed-in team (team.enter). It is cut down by `fullRota` (src/lib/full-rota.ts): rota
// names, jobs, standby, learning and notes only. Never away dates, contacts, training or
// under-18 detail. `links` says which pages the names, jobs and dates may open.
// A leader who may change the rota (`rota.edit` for their team, AV or Creative) also gets the
// Schedule desk's data (`desk`, streamed, src/lib/server/schedule-desk.ts) and its actions, so
// the page's Edit switch (?edit=1, read in the page, never here) turns it into the Schedule.
// Every write is the desk's own action: `callAction` with `expected`, checked per cell.
import { env } from 'cloudflare:workers';
import { can, type LeaderTeam } from '#lib/capabilities.js';
import { fullRota } from '#lib/full-rota.js';
import { addDays, getMeta, servicesInRange } from '#lib/server/db.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { workspaceFor } from '#lib/server/nav-team.js';
import { bothDesksActions, scheduleDesk } from '#lib/server/schedule-desk.js';
import type { PageServerLoad } from './$types';

/** How far the page reads either way: a year, as far as the Sheet's own Sundays usually go. */
const WEEKS = 53;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	// A Creative leader off the rota plans Creative Sundays here too (flow audit 2026-12-11): they
	// see the rota keyed by their sign-in id (no Sundays of their own) and the Creative edit desk.
	const offRotaLead =
		!can(locals.roles, 'team.enter') && can(locals.roles, 'rota.edit', 'creative');
	const rota = offRotaLead ? personKey(locals) : requireCan(locals, 'team.enter', url).rota;
	depends('rota:data');
	const today = todayIso();
	// A Sunday whose services are over moves on, as on This Sunday.
	const when = url.searchParams.get('when') === 'past' ? 'past' : 'ahead';
	// One step: the services chain onto the day they start from, beside the meta read.
	const [rows, meta] = await Promise.all([
		currentTeamDay(env.DB, today).then((from) =>
			when === 'past'
				? servicesInRange(env.DB, addDays(from, -WEEKS * 7), addDays(from, -1)).then((r) =>
						// Newest day first; services within one day keep their usual order.
						r.filter((s) => s.date < from).sort((a, b) => b.date.localeCompare(a.date))
					)
				: servicesInRange(env.DB, from, addDays(from, WEEKS * 7))
		),
		getMeta(env.DB)
	]);
	const cut = fullRota(rows, rota, meta?.creativeSlots ?? []);
	const desk = await editDesk(locals, rota, url.pathname);
	// The view (?view=) and one person's Sundays (?who=) are read by the page, never here: they
	// re-slice this same answer, so switching them makes no request (src/lib/view-param.ts).
	return {
		when,
		me: rota,
		links: {
			profiles: can(locals.roles, 'team.directory'),
			jobs: can(locals.roles, 'guides.read'),
			order: can(locals.roles, 'live.follow')
		},
		...cut,
		// Streamed: the volunteer's view never waits on it, and it is only read by people who may
		// edit (null for everyone else, so nothing of the Schedule reaches them).
		desk: desk ? scheduleDesk(env.DB, locals.roles, today, desk) : null
	};
};

/** The desk this person edits from the full rota: the team workspace they stand in when they may
 *  change its rota, else the one team they may change; null when they may change neither. */
async function editDesk(
	locals: App.Locals,
	rota: string,
	pathname: string
): Promise<LeaderTeam | null> {
	const may = (['av', 'creative'] as const).filter((t) => can(locals.roles, 'rota.edit', t));
	if (!may.length) return null;
	if (may.length === 1) return may[0];
	const ws = await workspaceFor(env.DB, { roles: locals.roles, person: rota }, pathname);
	return ws && (may as readonly string[]).includes(ws) ? (ws as LeaderTeam) : may[0];
}

// The Schedule's own actions, routed to the cell's desk (bothDesksActions); each checks
// `rota.edit` for that desk and refuses a cell of another desk (OTHER_DESK).
export const actions = bothDesksActions();
