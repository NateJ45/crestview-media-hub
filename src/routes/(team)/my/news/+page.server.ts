// Team news: every published item meant for you. The filter, search and sort (?view=, ?q=,
// ?sort=) are read in the page, never here, so a click on a pill never asks the server
// (CLAUDE.md "A view of one page never goes to the server"). Opening this page clears the "New"
// marker on My Sundays (news_seen); the items that were new still say so on this visit. Only
// your own row, always locals.rota.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { listRow } from '#lib/server/news-page.js';
import { coverViews } from '#lib/server/news-cover.js';
import { todayIso } from '#lib/server/db.js';
import type { NewsTeam } from '#lib/news-view.js';
import { requireCan } from '#lib/server/guards.js';
import { loadNewsManage, newsListActions } from '#lib/server/news-list-route.js';
import { personKey } from '#lib/server/person-key.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	// Everyone on a team, on the rota or off it (news.read, flow audit 2026-12-11). The "seen" marker
	// and unread are keyed by personKey: off the rota that is guest:<sign-in id>, never a typed name.
	requireCan(locals, 'news.read', url);
	// The leaders' list (drafts, archive, "Write news") is read beside the feed and only for someone
	// who may write news: for anyone else it is not in the data at all (news-list-route.ts).
	const manage = loadNewsManage(locals, url);
	const rota = personKey(locals);
	const today = todayIso();
	const reader = await readerFor(env.DB, rota, locals.roles, today);
	const found = await newsFor(env.DB, reader, rota, today);
	await markSeen(env.DB, rota);
	// A cover is drawn only while its picture still passes the rule (one query for all of them).
	const covers = await coverViews(env.DB, found);
	const managed = await manage;
	return {
		...(managed ? { manage: managed } : {}),
		canEdit: can(locals.roles, 'news.edit'),
		today,
		/** "For me" means a job or service of yours; leaders who see everything have none. */
		showMine: !reader.seesAll,
		/** Creative people keep a Creative chip even before the first Creative post. */
		myTeams: (can(locals.roles, 'shoots.read') ? ['creative'] : []) as NewsTeam[],
		items: found.map((n) => listRow(n, reader, covers.get(n.slug) ?? null))
	};
};

// "Write news" from the leaders' list: starts a draft and opens its editor. Checks 'news.write' again.
export const actions: Actions = newsListActions;
