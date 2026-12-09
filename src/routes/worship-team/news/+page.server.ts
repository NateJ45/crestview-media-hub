// Worship news: every published item meant for you (worship news and anything for everyone),
// pinned first then newest. Opening this page clears the "New" marker. Your own cursor only:
// keyed by rota name, or by sign-in id for someone off the rota (personKey).
import { env } from 'cloudflare:workers';
import { parseWiki } from '#lib/editor/index.js';
import { can } from '#lib/capabilities.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'worship.enter', url);
	const today = todayIso();
	const key = personKey(locals);
	const reader = await readerFor(env.DB, locals.rota, locals.roles, today);
	const items = await newsFor(env.DB, reader, key, today);
	await markSeen(env.DB, key);
	return {
		canWrite: can(locals.roles, 'worship.news'),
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
