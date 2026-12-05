// The equipment list for the team (README "Gear, faults and panic cards"). Never includes the
// coordinators' private notes.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { openFaultCounts } from '#lib/server/faults.js';
import { gearPhotos, listGear } from '#lib/server/gear.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'gear.read', url);
	const [items, faults] = await Promise.all([listGear(env.DB), openFaultCounts(env.DB)]);
	return { items, faults, photos: await gearPhotos(env.DB, items) };
};
