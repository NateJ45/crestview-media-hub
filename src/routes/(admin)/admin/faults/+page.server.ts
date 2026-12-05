// The coordinators' fault list (faults.manage). Quiet by design: no Sheet, no email.
// Archive, never delete.
import { env } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { listFaults, setFaultArchived, setFaultState } from '#lib/server/faults.js';
import { listGear, setGearState } from '#lib/server/gear.js';
import { impactLinesFor } from '#lib/server/gear-impact.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ depends, locals, url }) => {
	requireCan(locals, 'faults.manage', url);
	depends('rota:data');
	const [faults, archived, gear] = await Promise.all([
		listFaults(env.DB),
		listFaults(env.DB, { archived: true }),
		listGear(env.DB)
	]);
	// "If this is out" for each item with an open report that sits on a booth map.
	const impact = await impactLinesFor(env.DB, [
		...new Set(faults.filter((f) => f.state !== 'fixed' && f.gearId).map((f) => f.gearId ?? ''))
	]);
	return {
		impact,
		faults,
		archived,
		gearStates: Object.fromEntries(gear.map((g) => [g.id, g.state])),
		item: url.searchParams.get('item')
	};
};

const GONE = 'That report is not there any more. Reload the page.';
const idOf = async (request: Request, key = 'id') =>
	String((await request.formData()).get(key) ?? '');

export const actions: Actions = {
	state: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'faults.manage', url);
		const f = await request.formData();
		const ok = await setFaultState(env.DB, rota, String(f.get('id')), String(f.get('state')));
		return ok ? {} : fail(404, { message: GONE });
	},
	// "Mark item Watch it": the next person on that gear sees the amber lamp.
	watch: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'faults.manage', url);
		const ok = await setGearState(env.DB, rota, await idOf(request, 'gear'), 'watch');
		return ok
			? { message: 'Marked "Watch it". Change it back on the Gear page when it is sorted.' }
			: fail(404, { message: 'That item is not on the list any more.' });
	},
	archive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'faults.manage', url);
		const ok = await setFaultArchived(env.DB, rota, await idOf(request), true);
		return ok ? { message: 'Archived.' } : fail(404, { message: GONE });
	},
	unarchive: async ({ request, locals, url }) => {
		const { rota } = requireCan(locals, 'faults.manage', url);
		const ok = await setFaultArchived(env.DB, rota, await idOf(request), false);
		return ok ? { message: 'Back on the list.' } : fail(404, { message: GONE });
	}
};
