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
import { tvCrew } from '#lib/booth-tv.js';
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
	return { live, crew: tvCrew(team) };
};
