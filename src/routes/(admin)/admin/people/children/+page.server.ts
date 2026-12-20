// Linked children is a part of Safeguarding (/admin/people/safeguarding?view=children). This address keeps
// its query and forwards there; it checks what it always checked (`guardians.manage`). It still exports
// its own actions (a tab left open on the old build posts to them); each checks again.
import { redirect } from '@sveltejs/kit';
import { childrenForward } from '#lib/leader-forwards.js';
import { childrenActions } from '#lib/server/safeguarding-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'guardians.manage', url);
	redirect(308, childrenForward(url));
};

export const actions: Actions = childrenActions;
