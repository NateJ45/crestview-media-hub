// Academy editing (docs/LEADER-PAGES-PLAN.md step 11, part 3): the guides list, and on the same page
// the courses, learning paths, checklists, documents, training links and questions to check
// (`?kind=`). Each kind asks its own capability and is left out of the data for anyone without it;
// the load and the actions are in #lib/server/academy-editing-route.ts, shared with the old
// addresses that now forward here.
import { academyActions, academyLoad } from '#lib/server/academy-editing-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => academyLoad(event);

export const actions: Actions = academyActions;
