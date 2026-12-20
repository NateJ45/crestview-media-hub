// Worship news: every published item meant for you (worship news and anything for everyone),
// drawn by the same feed as every team's news. Opening this page clears the "New" marker. Your
// own cursor only: keyed by rota name, or by sign-in id for someone off the rota (personKey).
// The filter, search and sort are read in the page (CLAUDE.md "A view of one page never goes to
// the server").
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { coverViews } from '#lib/server/news-cover.js';
import { listRow } from '#lib/server/news-page.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { loadNewsManage, newsListActions } from '#lib/server/news-list-route.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.enter', url);
	// The worship leader's list of news (drafts, archive, "Write news"): only with 'news.write', read
	// beside the feed; for anyone else it is not in the data (news-list-route.ts).
	const manage = loadNewsManage(locals, url);
	const today = todayIso();
	const key = personKey(locals);
	const reader = await readerFor(env.DB, locals.rota, locals.roles, today);
	const found = await newsFor(env.DB, reader, key, today);
	await markSeen(env.DB, key);
	const covers = await coverViews(env.DB, found);
	const managed = await manage;
	return {
		...(managed ? { manage: managed } : {}),
		canEdit: can(locals.roles, 'team.news', 'worship'),
		today,
		showMine: false,
		items: found.map((n) => listRow(n, reader, covers.get(n.slug) ?? null))
	};
};

// "Write news" from the leaders' list: starts a draft and opens its editor. Checks 'news.write' again.
export const actions: Actions = newsListActions;
