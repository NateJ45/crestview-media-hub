// One Team news post at /my/news/<slug>. The same audience rule as the list (readerFor +
// fitsReader, through newsFor): a post the reader may not see, or that does not exist, is one
// plain 404. Opening it marks news seen the way the list does (news_seen, only moves forward,
// the person is always locals.rota); the frame never preloads this page (RECORDS_ON_OPEN).
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { parseWiki } from '#lib/editor/index.js';
import { can } from '#lib/capabilities.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { neighbours } from '#lib/news-view.js';
import { coverViews } from '#lib/server/news-cover.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	// Everyone on a team, on the rota or off it (news.read, flow audit 2026-12-11). The "seen" marker
	// and unread are keyed by personKey: off the rota that is guest:<sign-in id>, never a typed name.
	requireCan(locals, 'news.read', url);
	const rota = personKey(locals);
	const today = todayIso();
	const reader = await readerFor(env.DB, rota, locals.roles, today);
	const all = await newsFor(env.DB, reader, rota, today);
	const post = all.find((n) => n.slug === params.slug);
	if (!post) error(404, 'Not found');
	await markSeen(env.DB, rota);
	const { newer, older } = neighbours(all, post.slug);
	const link = (n: typeof post | null) => (n ? { slug: n.slug, title: n.title } : null);
	return {
		canEdit: can(locals.roles, 'news.edit'),
		post: {
			slug: post.slug,
			title: post.title,
			doc: parseWiki(post.body),
			cover: (await coverViews(env.DB, [post])).get(post.slug) ?? null,
			minutes: post.minutes,
			audience: post.audience,
			pinned: post.pinned,
			publishedAt: post.publishedAt,
			by: post.by,
			unread: post.unread
		},
		newer: link(newer),
		older: link(older)
	};
};
