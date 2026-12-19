// /admin/clips moved onto the page it is about (step 11): the preacher's OK is "Clips to OK" on
// Church overview. The Creative leader cannot open that page, so they go to the Social desk, which
// gives and takes back the OK on a week's clips: the oldest week with one waiting, unless named. This address keeps its guard (`clips.approve`) and
// forwards; the two actions stay exported, so a tab left open on the old build still posts here.
import { env } from 'cloudflare:workers';
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { clipsForward } from '#lib/leader-forwards.js';
import { clipsOkActions } from '#lib/server/clips-ok-route.js';
import { requireCan } from '#lib/server/guards.js';
import { oldestClipWeek } from '#lib/server/social-clips.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'clips.approve', url);
	const overview = can(locals.roles, 'staff.overview');
	const to = new URL(url);
	if (!overview && !to.searchParams.get('week')) {
		const week = await oldestClipWeek(env.DB).catch(() => null);
		if (week) to.searchParams.set('week', week);
	}
	redirect(overview ? 308 : 307, clipsForward(to, overview));
};

export const actions: Actions = clipsOkActions;
