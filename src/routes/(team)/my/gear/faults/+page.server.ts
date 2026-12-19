// The Faults tab of Gear (faults.manage: a leader or an admin). It was /admin/faults, which now
// forwards here; the load and the actions are in #lib/server/faults-route.ts, shared with that
// old address. Nobody else gets the list: the load refuses them.
import { faultActions, faultsLoad } from '#lib/server/faults-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => faultsLoad(event);

export const actions: Actions = faultActions;
