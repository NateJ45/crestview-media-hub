// Rota setup > Who's on: the coming dates of a team added in the hub, filled by its own leader
// (team-seats.ts). AV and Creative fill theirs on their own Schedule.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { requestPull } from '#lib/server/sync.js';
import { seatTeams } from '#lib/server/team-part.js';
import { teamSeatActions, teamSeatDays } from '#lib/server/team-seats.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'services.read', url);
	const teams = seatTeams(locals.roles);
	if (!teams.length) error(404, 'Not found');
	const today = todayIso();
	return {
		teams: await Promise.all(teams.map((t) => teamSeatDays(env.DB, t, today, personKey(locals))))
	};
};

export const actions = teamSeatActions(() => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, 'rota')
}));
