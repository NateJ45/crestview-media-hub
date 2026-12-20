// /admin/setup is the one page for Rota setup (step 11, part 5): the services, times and places
// (the default part) and each team's Jobs (`?show=jobs`, was /admin/setup/jobs). Each part is
// loaded only for the people who could open its old page, under that page's own guard, and only
// the asked part's data is read:
//   services  `services.read`, and the leader reaches every team (`reachesAll`)
//   jobs      `services.read` (each team's leaders change their own list; the actions check that)
// A leader of a team added in the hub only (`!reachesAll`) used to be sent from Setup to Jobs: they
// now land on `?show=jobs` and get ONLY the jobs part (their team's list, people and marks), with
// nothing of the services or places in the data and no menu. Both parts' actions are on the page;
// each action checks its own capability again.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { catalog, jobRecord, onSundayRota } from '#lib/catalog.js';
import { addedTeamPeople } from '#lib/server/added-team-people.js';
import { setupData } from '#lib/server/admin-data.js';
import { getKindDefaults } from '#lib/server/band-rota.js';
import { readComingRows, upcomingByJob } from '#lib/server/catalog.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { repeatViews } from '#lib/server/repeats.js';
import { jobActions, setupActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import { unseenByTeam } from '#lib/server/team-seats.js';
import { SETUP_VIEWS, type SetupView } from '#lib/setup-views.js';
import { addedJobTeams, reachesAll, teamReach } from '#lib/team-reach.js';
import { TEAM_LABELS } from '#lib/teams.js';
import type { ServerLoadEvent } from '@sveltejs/kit';

type Event = Pick<ServerLoadEvent, 'url' | 'locals' | 'depends'>;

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

/**
 * The Jobs part (the old /admin/setup/jobs load). Every team's leaders may read it; each team's
 * leaders change their own (jobs.av, jobs.creative, jobs.worship). The lists come with the layout.
 * A leader of a team added in the hub changes that team's list (`added`, team-reach.ts) and gets no
 * other team's jobs, people, marks or dates (`only`). An admin has every team's.
 */
export async function jobsData(locals: App.Locals, url: URL) {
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
}

/** The services, times and places part (the old /admin/setup load, once the person reaches every team). */
async function servicesData(locals: App.Locals) {
	const today = todayIso();
	const [data, repeats, bandWords, coming] = await Promise.all([
		setupData(env.DB),
		repeatViews(env.DB, today),
		getKindDefaults(env.DB),
		// Who is on which seat, so a service's sheet can say what a change would do.
		can(locals.roles, 'services.edit') ? readComingRows(env.DB, today) : []
	]);
	return {
		...data,
		repeats,
		/** The band's usual call time and rehearsal words, by service type. */
		bandWords,
		coming,
		canEdit: can(locals.roles, 'setup.edit'),
		canShare: can(locals.roles, 'services.edit'),
		/** Which teams' job numbers this person changes on a service type. */
		mine: {
			av: can(locals.roles, 'jobs.manage', 'av'),
			creative: can(locals.roles, 'jobs.manage', 'creative'),
			worship: can(locals.roles, 'jobs.manage', 'worship')
		},
		/** Read by tabs opened before adding moved to Services; take it out after December 2026. */
		add: false
	};
}

export async function setupLoad(event: Event) {
	const { locals, url, depends } = event;
	requireCan(locals, 'services.read', url);
	depends('rota:data');
	const asked = url.searchParams.get('show');
	// Everything in the services part is shared by every team. A leader of a team added in the hub
	// has only their own team's jobs in Rota setup (team-reach.ts): Jobs is their one part, so
	// nothing of the other teams' is read for them, and no menu is drawn.
	if (!reachesAll(locals.roles, 'services.read')) {
		if (asked !== 'jobs') redirect(303, '/admin/setup?show=jobs');
		return {
			view: 'jobs' as const,
			views: ['jobs'] as readonly SetupView[],
			...(await jobsData(locals, url))
		};
	}
	const views: readonly SetupView[] = SETUP_VIEWS;
	if (asked === 'jobs') return { view: 'jobs' as const, views, ...(await jobsData(locals, url)) };
	// Adding a service is on Services since 2026-12-19; an older link still gets there.
	if (url.searchParams.get('add') === 'special') redirect(307, '/my/schedule?add=1');
	return { view: 'services' as const, views, ...(await servicesData(locals)) };
}

export type SetupData = Awaited<ReturnType<typeof setupLoad>>;

const deps = (rota: string) => ({
	env,
	db: env.DB,
	refresh: () => requestPull(env, true, rota)
});

/** The Jobs actions, kept on the old /admin/setup/jobs address for a tab left open on the old build. */
export const setupJobActions = jobActions(deps);

/** Every action of both parts; each re-checks its own capability. */
export const setupAllActions = { ...setupActions(deps), ...jobActions(deps) };
