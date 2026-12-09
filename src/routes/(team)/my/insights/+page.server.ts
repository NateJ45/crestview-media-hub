// Insights (docs/REFERENCE.md "Insights"): your own numbers and the team's year as counts. The
// person is always `locals` (rota name for the rota, personKey for the Academy), never a form
// field or a search param; nothing is written. Every read is in `loadInsights`, one Promise.all.
import { env } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { loadInsights } from '#lib/server/insights.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'volunteer', url);
	return loadInsights(env.DB, { rota: locals.rota, person: personKey(locals) }, todayIso());
};
