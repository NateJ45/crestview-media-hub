// The full rota: every service from the church's today on (the next year), the whole team,
// read only, for anyone in the signed-in team (team.enter). It is cut down by `fullRota`
// (src/lib/full-rota.ts): rota names, jobs, standby, learning and notes only. Never away
// dates, contacts, training or under-18 detail.
import { env } from 'cloudflare:workers';
import { fullRota } from '#lib/full-rota.js';
import { addDays, getMeta, servicesInRange } from '#lib/server/db.js';
import { currentTeamDay } from '#lib/server/team-sundays.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

/** How far ahead the page reads: a year, as far as the Sheet's own Sundays usually go. */
const WEEKS_AHEAD = 53;

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	const { rota } = requireCan(locals, 'team.enter', url);
	depends('rota:data');
	const today = todayIso();
	// A Sunday whose services are over moves on, as on This Sunday.
	const from = await currentTeamDay(env.DB, today);
	const [rows, meta] = await Promise.all([
		servicesInRange(env.DB, from, addDays(from, WEEKS_AHEAD * 7)),
		getMeta(env.DB)
	]);
	const view = url.searchParams.get('view') === 'person' ? 'person' : 'sunday';
	return {
		view,
		me: rota,
		...fullRota(rows, rota, meta?.creativeSlots ?? [])
	};
};
