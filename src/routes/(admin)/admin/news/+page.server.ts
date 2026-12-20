// Moved to /my/news?manage=1 (/worship-team/news for the worship leader): step 11, leader pages
// move onto the page they are about. The address still answers with a 308 (after the same check as
// before), and "Write news" stays exported so a tab left open on the old build can still post here;
// the action checks 'news.write' again. The item editor, /admin/news/<slug>, stays where it is.
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { newsListForward } from '#lib/leader-forwards.js';
import { requireCan } from '#lib/server/guards.js';
import { newsListActions } from '#lib/server/news-list-route.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	requireCan(locals, 'news.write', url);
	// The worship leader's news lives on the worship page; everyone else's on /my/news.
	const worshipOnly =
		!can(locals.roles, 'news.edit') &&
		can(locals.roles, 'worship.enter') &&
		can(locals.roles, 'team.news', 'worship');
	redirect(308, newsListForward(url, worshipOnly));
};

export const actions: Actions = newsListActions;
