// /admin/pages moved onto Website and words (`/admin/content?show=pages`, step 11, part 4). Same
// capability check as before, then a 308 with the query kept (`websiteWordsForward`). The old `seed`
// action stays, for a tab left open on the old build; "Copy today's words in" is now each page's own
// button in its editor. The page editors stay under this address.
import { redirect } from '@sveltejs/kit';
import { websiteWordsForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { seedAllAction } from '#lib/server/website-words-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'pages.edit', url);
	redirect(308, websiteWordsForward(url, 'pages'));
};

export const actions: Actions = {
	seed: (event) => seedAllAction(event)
};
