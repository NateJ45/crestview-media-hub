// "Who's on" moved onto the service page and Many weeks (docs/LEADER-PAGES-PLAN.md step 11): a leader
// of a team added in the hub fills, empties and adds a place from the date's People tab, or from the
// Fill panel of Many weeks (`teamLeadSeats`, team-seats.ts; `slot` and `needed` on the service page).
// This address checks what it always did (`services.read`, and a team of the person's own to
// fill: otherwise a 404), then answers 308. It keeps the old `slot` and `seat` actions for a tab left
// open on the old build.
import { env } from 'cloudflare:workers';
import { error, redirect } from '@sveltejs/kit';
import { placesForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { requestPull } from '#lib/server/sync.js';
import { seatTeams } from '#lib/server/team-part.js';
import { teamSeatActions } from '#lib/server/team-seats.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'services.read', url);
	if (!seatTeams(locals.roles).length) error(404, 'Not found');
	redirect(308, placesForward());
};

export const actions = teamSeatActions(() => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, 'rota')
}));
