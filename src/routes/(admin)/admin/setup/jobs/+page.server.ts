// Rota setup > Jobs: each team's job list (the job catalogue). Every team's leaders may read it;
// each team's leaders change their own (jobs.av, jobs.creative). The lists come with the layout.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { onSundayRota } from '#lib/catalog.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { upcomingByJob } from '#lib/server/catalog.js';
import { requireCan } from '#lib/server/guards.js';
import { jobActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'services.read', url);
	const mine = { av: can(locals.roles, 'jobs.av'), creative: can(locals.roles, 'jobs.creative') };
	const [people, rows] =
		mine.av || mine.creative
			? await Promise.all([
					listPeople(env.DB),
					env.DB.prepare(`SELECT job, name, value FROM job_marks`).all<{
						job: string;
						name: string;
						value: string;
					}>()
				])
			: [[], { results: [] }];
	const marks: Record<string, Record<string, string>> = {};
	for (const m of rows.results) if (!onSundayRota(m.job)) (marks[m.job] ??= {})[m.name] = m.value;
	return {
		marks,
		/** Dates after today with someone on each job: what stopping it takes them off. */
		upcoming: mine.av || mine.creative ? await upcomingByJob(env.DB, todayIso()) : {},
		/** Full names, the key the marks are kept under. */
		people: people
			.filter((p) => (p.status === 'On rota' || p.creativeRota) && p.full)
			.map((p) => p.full)
			.sort(),
		mine,
		/** The band's seats are edited in Band setup. */
		canBand: can(locals.roles, 'worship.desk')
	};
};

export const actions = jobActions((rota) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
}));
