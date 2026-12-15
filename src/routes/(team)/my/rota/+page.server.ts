// The full rota, the old address of Many weeks (`/my/schedule`, docs/SERVICE-PAGE-PLAN.md slice
// 10): the same loader and the same actions (src/lib/server/many-weeks.ts), until `/my/rota`
// forwards in slice 12. Anyone in the signed-in team (team.enter), or a Creative leader off the rota.
import { bothDesksActions } from '#lib/server/schedule-desk.js';
import { loadManyWeeks } from '#lib/server/many-weeks.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	depends('rota:data');
	return loadManyWeeks(locals, url, 'team.enter');
};

export const actions = bothDesksActions();
