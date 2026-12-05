// The equipment list for the team (docs/REFERENCE.md "Gear, faults and panic cards"). Never includes the
// coordinators' private notes. A Creative-only reader gets the photo and video kit only (the kit
// bag, docs/REFERENCE.md); who has what is first names, and the Kit out strip is for Creative items only.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { isKitJob } from '#lib/kit.js';
import { todayIso } from '#lib/server/db.js';
import { openFaultCounts } from '#lib/server/faults.js';
import { gearPhotos, listGear } from '#lib/server/gear.js';
import { openLoans } from '#lib/server/gear-loans.js';
import { requireCan } from '#lib/server/guards.js';
import { mayTakeKit, onlyKit } from '#lib/server/kit-access.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (onlyKit(locals.roles)) requireCan(locals, 'shoots.read', url);
	else requireCan(locals, 'gear.read', url);
	const viewer = mayTakeKit(locals.roles) ? (locals.rota ?? '') : '';
	const [all, faults, loans] = await Promise.all([
		listGear(env.DB),
		openFaultCounts(env.DB),
		openLoans(env.DB, viewer)
	]);
	const items = onlyKit(locals.roles) ? all.filter((i) => isKitJob(i.job)) : all;
	const kitItems = items.filter((i) => isKitJob(i.job));
	return {
		items,
		faults,
		photos: await gearPhotos(env.DB, items),
		/** Open loans on Creative items, by item id (first names only). */
		loans: Object.fromEntries(kitItems.flatMap((i) => (loans[i.id] ? [[i.id, loans[i.id]]] : []))),
		today: todayIso(),
		av: !onlyKit(locals.roles),
		canManage: can(locals.roles, 'gear.manage')
	};
};
