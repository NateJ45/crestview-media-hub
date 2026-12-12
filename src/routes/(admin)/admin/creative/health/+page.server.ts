// Creative rota health (docs/CREATIVE-SPLIT-PLAN.md step 2): Photo and Video load per Creative rota
// person over the last 52 weeks and the bench for each job, through the AV rota health's own
// definitions (creative-health.ts over rota-health.ts). A lead of Creative or an admin only (a
// plain 404 for anyone else). Read only; no contacts, no away dates by name.
import { env } from 'cloudflare:workers';
import { creativeHealth } from '#lib/creative-health.js';
import { addDays, listPeople, listTraining, servicesInRange, todayIso } from '#lib/server/db.js';
import { requireLead } from '#lib/server/guards.js';
import { readCreativeTeam } from '#lib/server/creative-team.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireLead(locals, 'creative', url, 'health.read');
	depends('rota:data');
	const today = todayIso();
	const since = addDays(today, -364);
	const [services, people, training] = await Promise.all([
		servicesInRange(env.DB, since, addDays(today, 8 * 7 - 1)),
		listPeople(env.DB),
		listTraining(env.DB)
	]);
	// The one Creative team list (flow audit package 6), as the picker and People read it.
	const team = await readCreativeTeam(env.DB, today, { people, training });
	return creativeHealth(services, people, training, today, since, new Set(team.rota));
};
