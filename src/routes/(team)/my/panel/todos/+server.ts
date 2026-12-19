// What the To-dos side panel shows (docs/DESIGN.md "The right rail"): the person's own open to-dos,
// and the ones nobody has taken. Read only: ticking and taking post to the page's own actions
// (/my/todos). The same capability as the page, checked here because layout guards do not cover an
// endpoint; the person is always the viewer's key.
import { env } from 'cloudflare:workers';
import { json } from '@sveltejs/kit';
import { todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { listTodos } from '#lib/server/todos.js';
import { dueWords, todoViews, type Todo } from '#lib/todos.js';
import type { RequestHandler } from './$types';

/** How many free to-dos the panel lists; the page has them all. */
const OPEN_MAX = 8;

export const GET: RequestHandler = async ({ locals, url }) => {
	requireCan(locals, 'todos.read', url);
	const today = todayIso();
	const v = todoViews(await listTodos(env.DB), personKey(locals), today);
	const row = (t: Todo) => ({ id: t.id, title: t.title, when: dueWords(t.due, today) });
	return json(
		{
			mine: v.mine.map(row),
			open: v.open.slice(0, OPEN_MAX).map(row),
			moreOpen: Math.max(0, v.open.length - OPEN_MAX)
		},
		{ headers: { 'cache-control': 'private, no-store' } }
	);
};
