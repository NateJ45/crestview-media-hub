// Team news: every published item meant for you. The filter, search and sort (?view=, ?q=,
// ?sort=) are read in the page, never here, so a click on a pill never asks the server
// (CLAUDE.md "A view of one page never goes to the server"). Opening this page clears the "New"
// marker on My Sundays (news_seen); the items that were new still say so on this visit. Only
// your own row, always locals.rota.
import { env } from 'cloudflare:workers';
import { can } from '#lib/capabilities.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { listRow } from '#lib/server/news-page.js';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	const today = todayIso();
	const reader = await readerFor(env.DB, rota, locals.roles, today);
	const found = await newsFor(env.DB, reader, rota, today);
	await markSeen(env.DB, rota);
	return {
		canEdit: can(locals.roles, 'news.edit'),
		today,
		/** "For me" means a job or service of yours; leaders who see everything have none. */
		showMine: !reader.seesAll,
		items: found.map((n) => listRow(n, reader))
	};
};
