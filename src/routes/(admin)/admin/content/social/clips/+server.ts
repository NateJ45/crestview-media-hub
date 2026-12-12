// The clip OK moved to /admin/clips (flow audit round 2): this address sits under Content's
// content.list guard, which the church staff and the pastor do not hold. A +server route runs no
// layout load, so old links, bookmarks and emails still land for them.
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => redirect(308, `/admin/clips${url.search}`);
