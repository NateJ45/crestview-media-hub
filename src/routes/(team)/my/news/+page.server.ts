// Team news: every published item meant for you, pinned first then newest. Opening this page
// clears the "New" marker on My Sundays (news_seen); the items that were new still say so on
// this visit. Only your own row, always locals.rota.
import { env } from 'cloudflare:workers';
import { parseWiki } from '#lib/editor/index.js';
import { can } from '#lib/capabilities.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { requireRole } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const { rota } = requireRole(locals, 'volunteer', url);
	const today = todayIso();
	const reader = await readerFor(env.DB, rota, locals.roles, today);
	const items = await newsFor(env.DB, reader, rota, today);
	await markSeen(env.DB, rota);
	return {
		canEdit: can(locals.roles, 'news.edit'),
		items: items.map((n) => ({
			slug: n.slug,
			title: n.title,
			doc: parseWiki(n.body),
			audience: n.audience,
			pinned: n.pinned,
			publishedAt: n.publishedAt,
			by: n.by,
			unread: n.unread
		}))
	};
};
