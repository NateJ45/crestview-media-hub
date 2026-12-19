// The AV Schedule is Many weeks (docs/LEADER-PAGES-PLAN.md step 2, 2026-12-11; step 11, 2026-12-19).
// Everyone who may open this page is sent to `/my/schedule` with 308: someone who may change the rota
// to its Edit switch (the same ScheduleDesk), a pastor who may only read it to Many weeks. The old
// desk screen is gone; the actions stay exported because a tab left open on the old build still posts
// here (src/lib/server/schedule-desk.ts), and each still checks the person and the cell.
import { redirect } from '@sveltejs/kit';
import { requireCan } from '#lib/server/guards.js';
import { scheduleActions } from '#lib/server/schedule-desk.js';
import { opensScheduleDesk } from '#lib/schedule-link.js';
import { scheduleForward } from '#lib/leader-forwards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'rota.read', url);
	redirect(308, scheduleForward(url, opensScheduleDesk(locals.roles)));
};

export const actions = scheduleActions('av');
