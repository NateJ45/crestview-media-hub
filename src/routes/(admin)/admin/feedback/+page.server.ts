// Hub upkeep (step 11, part 5): feedback triage (new, noted, done; archive never delete) and, on the
// same page, search upkeep, speed, chat oversight and the logs (`?show=`). Each part asks its own
// capability and is left out of the data for anyone without it; the load and the actions are in
// #lib/server/upkeep-route.ts, shared with the old addresses that now forward here. Nothing here
// sends anything.
import { upkeepActions, upkeepLoad } from '#lib/server/upkeep-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => upkeepLoad(event);

export const actions: Actions = upkeepActions;
