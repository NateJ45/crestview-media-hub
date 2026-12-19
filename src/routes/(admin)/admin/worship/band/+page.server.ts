// The band desk moved onto the service page and Many weeks (docs/LEADER-PAGES-PLAN.md step 11): a
// date's People tab holds the seats, its Times tab the rehearsal words, notes and the "band needed"
// switch. This address checks what it always did (`band.read`, and the hub setting `bandRota`: off is
// a 404), then answers 308 with `?day=` turned into that date's page. It keeps the old actions, so a
// tab left open on the old build still saves (src/lib/server/band-desk-actions.ts).
import { redirect } from '@sveltejs/kit';
import { bandDeskForward } from '#lib/leader-forwards.js';
import { bandDeskActions } from '#lib/server/band-desk-actions.js';
import { requireBand } from '#lib/server/band-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	await requireBand(locals, url, 'band.read');
	redirect(308, bandDeskForward(url));
};

export const actions: Actions = bandDeskActions;
