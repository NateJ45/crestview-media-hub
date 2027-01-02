// Sign-ups (docs/DESIGN.md "Sign-ups list"): everybody who signed up for a team this leader answers
// for, as one list, and beside it everyone in their first eight weeks (`?view=weeks`). Each team's
// sign-ups ask that team's own capability and are left out of the data for anyone without it; the load
// and the actions are in #lib/server/enquiries-route.ts, shared with the two old addresses that
// forward here.
import { signupsActions, signupsLoad } from '#lib/server/enquiries-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => signupsLoad(event);

export const actions: Actions = signupsActions;
