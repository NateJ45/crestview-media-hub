// The AV team's "Scheduling" view of /my/team/people (step 11; it was /admin/people, which forwards
// here and still exports these actions for a tab left open on the old build). Everybody on the hub's
// list, each row with what they can do. Contact details are in the data only for rota.read (a leader,
// an admin or the pastor, who reads). The table only shows; one person's status, last Sunday, email,
// services and limit are changed in their panel (`PersonControls`), through the roster.edit actions
// here, which also open the jobs somebody still holds when they come off (leaving.ts). `rosterDesk`
// answers null for anyone without rota.read, so the field is left out of the page data on the server.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { catalog } from '#lib/catalog.js';
import { rosterData } from './admin-data.js';
import { addedMarks, getMeta, listTraining } from './db.js';
import { enquiryPrefill, getEnquiry } from './enquiries.js';
import { minorsNow } from './minors.js';
import { jobsHeld } from './profiles.js';
import { rosterActions } from './roster-setup-route.js';
import { requestPull } from './sync.js';
import { trainingRow } from './training-paths.js';

/**
 * The Roster, or null when this person may not read it. `from` (an enquiry's number, `?from=`)
 * fills the "Add someone" sheet from that enquiry, for a leader who may read enquiries.
 */
export async function rosterDesk(locals: App.Locals, url: URL) {
	if (!can(locals.roles, 'rota.read')) return null;
	const fromId = Number(url.searchParams.get('from') ?? '');
	const fromEnquiry =
		Number.isInteger(fromId) &&
		fromId > 0 &&
		can(locals.roles, 'roster.edit') &&
		(can(locals.roles, 'enquiries.read', 'av') || can(locals.roles, 'enquiries.read', 'creative'))
			? getEnquiry(env.DB, fromId).then((e) => (e ? enquiryPrefill(e) : null))
			: null;
	const [roster, meta, training, marks, minors, prefill] = await Promise.all([
		rosterData(env.DB),
		getMeta(env.DB),
		listTraining(env.DB),
		addedMarks(env.DB),
		// How many are under 18, for the filter (minors.read only; null hides it).
		can(locals.roles, 'minors.read') ? minorsNow(env.DB) : null,
		fromEnquiry
	]);
	// The jobs people are scheduled for: AV's and Creative's, added ones too.
	const jobs = catalog().jobs.filter((j) => !j.retired && ['av', 'creative'].includes(j.team));
	return {
		...roster,
		prefill,
		jobList: jobs.map((j) => ({ value: j.key, label: j.name })),
		/** By name on the schedule: what each person can do and is learning. */
		jobs: Object.fromEntries(
			roster.people.map((p) => [p.rota, jobsHeld(jobs, trainingRow(training, p), marks, p.full)])
		),
		under18: minors ? minors.size : null,
		canEdit: can(locals.roles, 'roster.edit'),
		choices: { services: meta?.choices?.services ?? ['Both'] }
	};
}
export type RosterDesk = NonNullable<Awaited<ReturnType<typeof rosterDesk>>>;

const deps = (rota: string) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room (a real snapshot takes 10 to 20 s); the page shows the
	// saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
});

/** The old names (`person`, `add`), for /admin/people, which a tab left open on the old build still posts to. */
export const rosterOldActions = rosterActions(deps);

/** The same two writes under names that cannot meet the directory's actions on /my/team/people. */
export const rosterPage = rosterActions(deps);
export const rosterPageActions = {
	rosterPerson: rosterPage.person,
	rosterAdd: rosterPage.add
};
