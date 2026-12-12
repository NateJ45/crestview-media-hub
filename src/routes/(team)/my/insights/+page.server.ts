// Insights (docs/REFERENCE.md "Insights"): your own numbers and the team's year as counts. The
// person is always `locals` (rota name for the rota, personKey for the Academy), never a form
// field or a search param; nothing is written. Every read is in `loadInsights`, one Promise.all.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { can } from '#lib/capabilities.js';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { loadInsights } from '#lib/server/insights.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'insights.read', url);
	// Off the rota (flow audit 2026-12-11) there is no rota name: the team's counts and their own
	// Academy numbers only, never a Roster person's rows under a typed name.
	const rota = can(locals.roles, 'team.enter') ? locals.rota : null;
	return loadInsights(env.DB, { rota, person: personKey(locals) }, todayIso());
};
