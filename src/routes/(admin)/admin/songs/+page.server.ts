// /admin/songs moved onto Reports: the Song log is `/admin/report?show=songs` (step 11, part 5).
// Same capability check as before, then a 308 with the query kept (the date range). The old
// actions stay, for a tab left open on the old build. The CCLI file stays at /admin/songs/csv.
import { redirect } from '@sveltejs/kit';
import { songsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { songsActions } from '#lib/server/reports-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'songs.manage', url);
	redirect(308, songsForward(url));
};

export const actions: Actions = songsActions;
