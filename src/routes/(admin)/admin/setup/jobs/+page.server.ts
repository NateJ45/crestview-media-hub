// Rota setup > Jobs: each team's job list (the job catalogue). Every team's leaders may read it;
// each team's leaders change their own (jobs.av, jobs.creative, jobs.worship). The lists come with
// the layout. A leader of a team added in the hub changes that team's list (`added`, team-reach.ts)
// and gets no other team's jobs, people, marks or dates (`only`). An admin has every team's.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { catalog, jobRecord, onSundayRota } from '#lib/catalog.js';
import { addedTeamPeople } from '#lib/server/added-team-people.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { upcomingByJob } from '#lib/server/catalog.js';
import { requireCan } from '#lib/server/guards.js';
import { jobActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import { unseenByTeam } from '#lib/server/team-seats.js';
import { addedJobTeams, teamReach } from '#lib/team-reach.js';
import { TEAM_LABELS } from '#lib/teams.js';
import type { PageServerLoad } from './$types';

/** Each hub job's marks by full name, for the jobs asked about. */
async function marksOf(wanted: (job: string) => boolean) {
	const { results } = await env.DB.prepare(`SELECT job, name, value FROM job_marks`).all<{
		job: string;
		name: string;
		value: string;
	}>();
	const marks: Record<string, Record<string, string>> = {};
	for (const m of results) if (wanted(m.job)) (marks[m.job] ??= {})[m.name] = m.value;
	return marks;
}

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'services.read', url);
	const reach = teamReach(locals.roles, 'services.read');
	// The teams added in the hub whose list this person changes: their own, or every one for an admin.
	const keys = addedJobTeams().filter((t) => can(locals.roles, 'jobs.manage', t));
	const [members, unseen] = await Promise.all([
		addedTeamPeople(env.DB, keys),
		unseenByTeam(env.DB, keys, todayIso())
	]);
	const added = keys.map((team) => ({
		team,
		name: TEAM_LABELS[team] ?? team,
		people: members[team],
		unseen: unseen[team] ?? []
	}));
	if (reach !== 'all')
		return {
			only: true,
			added,
			jobs: catalog().jobs.filter((j) => keys.includes(j.team)),
			marks: keys.length ? await marksOf((job) => keys.includes(jobRecord(job)?.team ?? '')) : {},
			upcoming: Object.fromEntries(
				Object.entries(await upcomingByJob(env.DB, todayIso())).filter(([job]) =>
					keys.includes(jobRecord(job)?.team ?? '')
				)
			) as Record<string, number>,
			people: [] as string[],
			mine: { av: false, creative: false, worship: false }
		};
	const mine = {
		av: can(locals.roles, 'jobs.manage', 'av'),
		creative: can(locals.roles, 'jobs.manage', 'creative'),
		worship: can(locals.roles, 'jobs.manage', 'worship')
	};
	const [people, marks] =
		mine.av || mine.creative
			? await Promise.all([listPeople(env.DB), marksOf((job) => !onSundayRota(job))])
			: [[], {}];
	return {
		only: false,
		added,
		jobs: null,
		marks,
		/** Dates after today with someone on each job: what stopping it takes them off. */
		upcoming: mine.av || mine.creative ? await upcomingByJob(env.DB, todayIso()) : {},
		/** Full names, the key the marks are kept under. */
		people: people
			.filter((p) => (p.status === 'On rota' || p.creativeRota) && p.full)
			.map((p) => p.full)
			.sort(),
		mine
	};
};

export const actions = jobActions((rota) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
}));
