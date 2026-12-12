// People: the whole Roster in one list (merged with the old Roster page, 2026-12-10), each row
// with how far along their jobs are. Contact details are shown here only: coordinators and admins (rota.read, checked below).
// Adding people and editing their status, last date, email, services and monthly limit go to the
// hub through the roster.edit actions. Setting someone Not on rota (or a last Sunday) also offers
// to open the jobs they still hold (leaving.ts).
import { env } from 'cloudflare:workers';
import { can, mayLead } from '#lib/capabilities.js';
import { rosterData } from '#lib/server/admin-data.js';
import { minorsNow } from '#lib/server/minors.js';
import { peopleList } from '#lib/server/people-profile.js';
import { getMeta } from '#lib/server/db.js';
import { enquiryPrefill, getEnquiry } from '#lib/server/enquiries.js';
import { isCreativeSlot } from '#lib/rota-types.js';
import { requireCan } from '#lib/server/guards.js';
import { futureJobs } from '#lib/server/leaving.js';
import { rosterActions } from '#lib/server/roster-setup-route.js';
import { requestPull } from '#lib/server/sync.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'rota.read', url);
	depends('rota:data');
	// "Add <name> to the Roster" from an enquiry card: only its number is in the address; the name,
	// email and jobs are read here, for a leader who may read enquiries (package 6 of the flow audit).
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
		serviceNames: meta?.setup?.services.map((s) => s.name) ?? [],
		choices: {
			services: meta?.choices?.services ?? ['Both'],
			maxPerMonth: meta?.choices?.maxPerMonth ?? ['1', '2', '3', '4', '5']
		}
	};
};

export const actions = rosterActions((rota) => ({
	env,
	db: env.DB,
	// Queue a pull in the realtime room (a real snapshot takes 10 to 20 s); the page shows the
	// saved value until the copy catches up.
	refresh: () => requestPull(env, true, rota)
}));
