// /admin/meetings moved onto the page the team reads: /my/events, Meetings view (docs/REFERENCE.md
// "Events rota"). The load answers 308 after the same capability check as before; the `start` action
// stays here, from the shared module, for a tab left open on the old build. The editor at
// /admin/meetings/<slug> is unchanged.
import { redirect } from '@sveltejs/kit';
import { meetingsForward } from '#lib/leader-forwards.js';
import { meetingActions } from '#lib/server/meetings-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'meetings.edit', url);
	redirect(308, meetingsForward(url));
};

export const actions = meetingActions;
