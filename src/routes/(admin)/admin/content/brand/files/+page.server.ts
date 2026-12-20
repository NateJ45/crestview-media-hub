// The brand kit's files shelf moved under the list editor (`/admin/content/brand/logos#files`, step 11,
// part 4). Same capability check as before, then a 308 with the query kept (`brandFilesForward`). The old
// actions stay, for a tab left open on the old build.
import { redirect } from '@sveltejs/kit';
import { brandFilesForward } from '#lib/leader-forwards.js';
import { brandFilesOldActions } from '#lib/server/brand-files-route.js';
import { requireCan } from '#lib/server/guards.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'brand.edit', url);
	redirect(308, brandFilesForward(url));
};

export const actions: Actions = brandFilesOldActions;
