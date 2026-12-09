// Moved (src/lib/content/moved.ts): /worship/news is now /worship-team/news. Permanent, query kept.
import { redirect } from '@sveltejs/kit';
import { worshipMovedTo } from '#lib/content/moved.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, worshipMovedTo('news', url.search));
};
