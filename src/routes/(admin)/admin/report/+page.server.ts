import { reportsActions, reportsLoad } from '#lib/server/reports-route.js';
import type { Actions, PageServerLoad } from './$types';

// /admin/report is "Reports": the report, Rota health and the Song log, picked by the Show menu
// (`?show=`). The admin layout guards the page; the parts and who gets each are in
// reports-route.ts. The old health and songs actions live here too and each asks its own capability.
export const load: PageServerLoad = reportsLoad;

export const actions: Actions = reportsActions;
