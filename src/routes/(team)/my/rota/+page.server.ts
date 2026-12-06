// The full rota: every service from the church's today on (the next year), or the year before
// it (?when=past, newest first, for looking back), the whole team, read only, for anyone in
// the signed-in team (team.enter). It is cut down by `fullRota` (src/lib/full-rota.ts): rota
// names, jobs, standby, learning and notes only. Never away dates, contacts, training or
// under-18 detail. `links` says which pages the names, jobs and dates may open.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { fullRota } from '#lib/full-rota.js';
import { addDays, getMeta, servicesInRange } from '#lib/server/db.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

/** How far the page reads either way: a year, as far as the Sheet's own Sundays usually go. */
const WEEKS = 53;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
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
		...cut
	};
};
