// One Worship news post at /worship-team/news/<slug>: the same audience rule as the list
// (readerFor + fitsReader, through newsFor), so a post the reader may not see, or that does not
// exist, is one plain 404. The person is personKey(locals), as on the list.
import { env } from 'cloudflare:workers';
import { error } from '@sveltejs/kit';
import { parseWiki } from '#lib/editor/index.js';
import { canEditNewsFor } from '#lib/worship-access.js';
import { markSeen, newsFor, readerFor } from '#lib/server/announcements.js';
import { neighbours } from '#lib/news-view.js';
import { coverViews } from '#lib/server/news-cover.js';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'worship.enter', url);
	const today = todayIso();
	const key = personKey(locals);
	const reader = await readerFor(env.DB, locals.rota, locals.roles, today);
	const all = await newsFor(env.DB, reader, key, today);
	const post = all.find((n) => n.slug === params.slug);
	if (!post) error(404, 'Not found');
	await markSeen(env.DB, key);
	const { newer, older } = neighbours(all, post.slug);
	const link = (n: typeof post | null) => (n ? { slug: n.slug, title: n.title } : null);
	return {
		canEdit: canEditNewsFor(locals.roles, post.audience),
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
