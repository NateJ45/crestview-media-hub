// Search inside chat (chat parity package 4, docs/REFERENCE.md "Team chat"):
//   GET ?q=<words and modifiers>   in:, from:, has:file, has:link, before:, after:, is:saved and a
//                                  trailing * (word starts), as chips or typed.
// The same fixed predicate as the hub search (`CHAT_FILTER_EXISTS`, build E): typed values are bound
// parameters, every row passes `visibleUnit` with the person's own `chat:<room>` tokens, so a room
// they cannot open gives nothing however it is asked. Private, never cached, chat rows only.
import { error, json } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { parseFilters } from '#lib/chat-hub.js';
import { chatAvailable, viewerOf } from '#lib/server/chat.js';
import { requireCan } from '#lib/server/guards.js';
import { refreshIndex } from '#lib/server/search/refresh.js';
import { searchChatFiltered } from '#lib/server/search/query.js';
import { viewerOf as queryViewer } from '#lib/server/search/request.js';
import { scopeFor } from '#lib/server/search/viewer.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.role) error(404, 'Not found');
	requireCan(locals, 'chat.read', url);
	const viewer = viewerOf(locals);
	if (!(await chatAvailable(env.DB, viewer))) error(404, 'Not found');
	const q = (url.searchParams.get('q') ?? '').slice(0, 240);
	const typed = parseFilters(q);
	const empty = !typed.words.trim() && !Object.values(typed.f).some(Boolean);
	if (empty) return json({ hits: [] }, { headers: { 'cache-control': 'private, no-store' } });
	const qv = queryViewer(locals);
	await refreshIndex(env.DB, { today: qv.today });
	const scope = await scopeFor(env.DB, qv);
	const found = await searchChatFiltered(env.DB, scope, typed.words, typed.f, {
		perGroup: 30,
		person: viewer.key
	});
	const hits = (found.groups[0]?.hits ?? []).map((h) => ({
		ref: h.ref,
		id: Number(/^chat:(\d+)/.exec(h.ref)?.[1] ?? 0),
		title: h.title,
		note: h.note,
		href: h.href,
		date: h.date,
		snippet: h.snippet
	}));
	return json({ hits }, { headers: { 'cache-control': 'private, no-store' } });
};
