// The leaders' fault list (faults.manage), on /my/gear/faults since step 11 (it was /admin/faults,
// which forwards there and still exports these actions for a tab left open on the old build).
// Quiet by design: no Sheet, no email. Archive, never delete. Each action re-checks faults.manage.
import { env } from 'cloudflare:workers';
import { fail, type RequestEvent } from '@sveltejs/kit';
import { requireCan } from './guards.js';
import { listFaults, setFaultArchived, setFaultState } from './faults.js';
import { listGear, setGearState } from './gear.js';
import { impactLinesFor } from './gear-impact.js';

export async function faultsLoad({
	depends,
	locals,
	url
}: Pick<RequestEvent, 'locals' | 'url'> & { depends: (dep: string) => void }) {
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
}

const GONE = 'That report is not there any more. Reload the page.';
const idOf = async (request: Request, key = 'id') =>
	String((await request.formData()).get(key) ?? '');

export async function faultState({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'faults.manage', url);
	const f = await request.formData();
	const ok = await setFaultState(env.DB, rota, String(f.get('id')), String(f.get('state')));
	return ok ? {} : fail(404, { message: GONE });
}

/** "Mark item Watch it": the next person on that gear sees the amber lamp. */
export async function faultWatch({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'faults.manage', url);
	const ok = await setGearState(env.DB, rota, await idOf(request, 'gear'), 'watch');
	return ok
		? { message: 'Marked "Watch it". Change it back on the Gear page when it is sorted.' }
		: fail(404, { message: 'That item is not on the list any more.' });
}

export async function faultArchive({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'faults.manage', url);
	const ok = await setFaultArchived(env.DB, rota, await idOf(request), true);
	return ok ? { message: 'Archived.' } : fail(404, { message: GONE });
}

export async function faultUnarchive({ request, locals, url }: RequestEvent) {
	const { rota } = requireCan(locals, 'faults.manage', url);
	const ok = await setFaultArchived(env.DB, rota, await idOf(request), false);
	return ok ? { message: 'Back on the list.' } : fail(404, { message: GONE });
}

export const faultActions = {
	state: faultState,
	watch: faultWatch,
	archive: faultArchive,
	unarchive: faultUnarchive
};
