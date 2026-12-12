// The Away check is gone (docs/LEADER-PAGES-PLAN.md step 2; flow audit, Nathan 2026-12-11): since
// the hub became the rota master both away records live in the hub, so there is nothing left to
// settle. The old address answers 308 to the Schedule desk, where away dates show on each Sunday.
import { redirect } from '@sveltejs/kit';
import { SCHEDULE_DESK } from '#lib/schedule-link.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	redirect(308, SCHEDULE_DESK);
};
