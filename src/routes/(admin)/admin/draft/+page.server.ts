// Draft rota moved onto Many weeks (docs/LEADER-PAGES-PLAN.md step 11, Nathan 2026-12-19): the
// helper's suggestions are the Suggestions panel on `/my/schedule?view=weeks` (`suggest=1` opens it,
// `weeks=` kept). The saved practice rota has no screen any more (its table and rows are untouched).
// The load still checks what it checked (`rota.read`) and answers 308; the actions stay exported
// (src/lib/server/draft-route.ts) because a tab left open on the old build still posts here.
import { redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { draftActions } from '#lib/server/draft-route.js';
import { draftForward } from '#lib/leader-forwards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'rota.read', url);
	redirect(308, draftForward(url));
};

export const actions = draftActions();
