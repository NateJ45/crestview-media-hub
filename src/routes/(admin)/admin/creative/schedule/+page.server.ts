// The Creative desk's Schedule is Many weeks (docs/CREATIVE-SPLIT-PLAN.md step 2; step 11 of
// docs/LEADER-PAGES-PLAN.md, 2026-12-19). A lead of Creative, an admin or a reader (the pastor) is
// sent to `/my/schedule` with 308, as the AV Schedule is: whoever may change the rota to its Edit
// switch, a reader to Many weeks. The shoots and Creative events once listed beside the desk are on
// Events and Shoots. The old screen is gone; the actions stay exported for a tab left open on the old
// build, and each still checks, on the server, that the cell is a Photo or Video one.
import { redirect } from '@sveltejs/kit';
import { scheduleActions } from '#lib/server/schedule-desk.js';
import { requireLead } from '#lib/server/guards.js';
import { opensScheduleDesk } from '#lib/schedule-link.js';
import { scheduleForward } from '#lib/leader-forwards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireLead(locals, 'creative', url, 'rota.read');
	redirect(308, scheduleForward(url, opensScheduleDesk(locals.roles)));
};

// Photo and Video only: any other cell is refused on the server (OTHER_DESK).
export const actions = scheduleActions('creative');
