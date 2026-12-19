// The equipment list for the team (docs/REFERENCE.md "Gear, faults and panic cards"). Never includes the
// coordinators' private notes. A Creative-only reader gets the photo and video kit only (the kit
// bag, docs/REFERENCE.md); who has what is first names, and the Kit out strip is for Creative items only.
// A person with gear.manage also gets `leader` (private notes, the archived list, ports, guides, the
// picture library: #lib/server/gear-route.ts) and the add, edit and archive actions, which were
// /admin/gear; it is left out of the data for everyone else.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { isKitJob } from '#lib/kit.js';
import { todayIso } from '#lib/server/db.js';
import { openFaultCounts } from '#lib/server/faults.js';
import { gearPhotos, listGear } from '#lib/server/gear.js';
import { openLoans } from '#lib/server/gear-loans.js';
import { listUpkeep } from '#lib/server/gear-upkeep.js';
import { requireCan } from '#lib/server/guards.js';
import { mayTakeKit, onlyKit } from '#lib/server/kit-access.js';
import { gearLeaderData, gearManageActions } from '#lib/server/gear-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (onlyKit(locals.roles)) requireCan(locals, 'shoots.read', url);
	else requireCan(locals, 'gear.read', url);
	const viewer = mayTakeKit(locals.roles) ? (locals.rota ?? '') : '';
	const shown = (all: Awaited<ReturnType<typeof listGear>>) =>
		onlyKit(locals.roles) ? all.filter((i) => isKitJob(i.job)) : all;
	const allP = listGear(env.DB);
	const [all, faults, loans, upkeep, photos, leader] = await Promise.all([
		allP,
		openFaultCounts(env.DB),
		openLoans(env.DB, viewer),
		// Upkeep is the booths' own (gear.read); a Creative-only reader gets no due column.
		onlyKit(locals.roles) ? [] : listUpkeep(env.DB),
		// The pictures chain onto the list, so they do not wait for the other reads.
		allP.then((a) => gearPhotos(env.DB, shown(a))),
		// The leaders' part chains onto the list too (its ports are for the live items).
		allP.then((a) => gearLeaderData(locals, a))
	]);
	const items = shown(all);
	const kitItems = items.filter((i) => isKitJob(i.job));
	// The soonest job on each item, for the list's "Next upkeep" column and its Due soon chip.
	const due: Record<string, { nextDue: string; what: string; jobs: number }> = {};
	for (const j of upkeep) {
		if (!j.gearId) continue;
		const d = due[j.gearId];
		if (!d) due[j.gearId] = { nextDue: j.nextDue, what: j.what, jobs: 1 };
		else {
			d.jobs += 1;
			if (j.nextDue < d.nextDue) Object.assign(d, { nextDue: j.nextDue, what: j.what });
		}
	}
	return {
		items,
		faults,
		due,
		photos,
		/** Open loans on Creative items, by item id (first names only). */
		loans: Object.fromEntries(kitItems.flatMap((i) => (loans[i.id] ? [[i.id, loans[i.id]]] : []))),
		today: todayIso(),
		av: !onlyKit(locals.roles),
		canManage: can(locals.roles, 'gear.manage'),
		/** Only with gear.manage; absent for everyone else. */
		leader: leader ?? undefined,
		/** The Faults tab and the faults link on a row: faults.manage only. */
		canFaults: can(locals.roles, 'faults.manage')
	};
};

export const actions: Actions = gearManageActions;
