// Worship help (the worship team's own "Something's wrong?" door): the band and choir help cards and
// the feedback sheet. Nothing from booth gear, and nothing is logged from a card. Open to the
// worship workspace, on the Roster or off it.
import { can } from '#lib/capabilities.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.enter', url);
	return { canSend: can(locals.roles, 'feedback.send') };
};
