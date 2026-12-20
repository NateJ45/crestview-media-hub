// Rota setup. The services (name, usual place, livestream), the places and "Add a special
// service" are every team's leaders' (services.edit); the times and the swap date are setup.edit
// (AV leaders). Coordinators and extra recipients are shown, never edited. The teams' Jobs are the
// `?show=jobs` part (was /admin/setup/jobs, step 11 part 5). The hub's own switches (search, phone
// notices, the switch-on cards, the booth code) are on /admin/switches. The parts and who gets each
// are in setup-route.ts.
import { setupAllActions, setupLoad } from '#lib/server/setup-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = setupLoad;

export const actions: Actions = setupAllActions;
