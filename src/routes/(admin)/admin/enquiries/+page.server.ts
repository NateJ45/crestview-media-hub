// Sign-ups (docs/LEADER-PAGES-PLAN.md step 3, then step 11 part 2): the "Try a Sunday" board for the
// AV and Creative desks, plus, on the same page, the worship band and choir sign-ups (`?view=band`)
// and everyone in their first eight weeks (`?view=weeks`). Each part asks its own capability and is
// left out of the data for anyone without it; the load and the actions are in
// #lib/server/enquiries-route.ts, shared with the two old addresses that now forward here.
import { signupsActions, signupsLoad } from '#lib/server/enquiries-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => signupsLoad(event);

export const actions: Actions = signupsActions;
