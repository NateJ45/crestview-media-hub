// Many weeks (docs/SERVICE-PAGE-PLAN.md slice 10): every service from today on, for every team.
// The loader and the Schedule desk's actions are shared with the old full rota address
// (src/lib/server/many-weeks.ts), so both addresses draw the same rota. Opens with `service.read`;
// a guest who is not on the rota gets first names only.
import { bothDesksActions } from '#lib/server/schedule-desk.js';
import { loadManyWeeks } from '#lib/server/many-weeks.js';
import { suggestActions } from '#lib/server/draft-route.js';
import { serviceMakeActions } from '#lib/server/service-make-actions.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	return loadManyWeeks(locals, url, 'service.read');
};

export const actions = {
	...bothDesksActions(),
	...suggestActions(),
	...(serviceMakeActions() as ReturnType<typeof bothDesksActions>)
};
