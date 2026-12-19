// The AV Roster, as the leaders' view of /my/team/people (step 11; it was /admin/people, which
// forwards here and still exports these actions for a tab left open on the old build). The whole
// Roster in one list, each row with how far along their jobs are. Contact details are in the data
// only for rota.read (a leader, an admin or the pastor, who reads). Adding people and editing their
// status, last date, email, services and monthly limit go to the hub through the roster.edit
// actions; setting someone Not on rota (or a last Sunday) also offers to open the jobs they still
// hold (leaving.ts). `rosterDesk` answers null for anyone without rota.read, so the field is left
// out of the page data on the server.
import { env } from 'cloudflare:workers';
import { can, mayLead } from '#lib/capabilities.js';
import { rosterData } from './admin-data.js';
import { getMeta } from './db.js';
import { enquiryPrefill, getEnquiry } from './enquiries.js';
import { futureJobs } from './leaving.js';
import { minorsNow } from './minors.js';
import { peopleList } from './people-profile.js';
import { rosterActions } from './roster-setup-route.js';
import { requestPull } from './sync.js';
import { isCreativeSlot } from '#lib/rota-types.js';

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
	const canEdit = can(locals.roles, 'roster.edit');
	const [roster, meta, training, minors, prefill, future] = await Promise.all([
		rosterData(env.DB),
		getMeta(env.DB),
		peopleList(env.DB, { all: true }),
		// How many are under 18, for the chip (minors.read only; null hides it).
		can(locals.roles, 'minors.read') ? minorsNow(env.DB) : null,
		fromEnquiry,
		// The jobs each person still holds, for the sheet's "Open these for cover".
		canEdit ? futureJobs(env.DB) : ({} as Awaited<ReturnType<typeof futureJobs>>)
	]);
	const creative = mayLead(locals, 'creative');
	return {
		...roster,
		prefill,
		training,
		under18: minors ? minors.size : null,
		canEdit,
		// By lower-cased rota name; `mine` = this leader may open it (Photo and Video are Creative's).
		future: Object.fromEntries(
			Object.entries(future).map(([name, jobs]) => [
				name,
				jobs.map((j) => ({
					key: `${j.id}:${j.slot}`,
					date: j.date,
					job: j.job,
					mine: creative || !isCreativeSlot(j.slot)
				}))
			])
		),
		choices: {
			services: meta?.choices?.services ?? ['Both'],
			maxPerMonth: meta?.choices?.maxPerMonth ?? ['1', '2', '3', '4', '5']
		}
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
