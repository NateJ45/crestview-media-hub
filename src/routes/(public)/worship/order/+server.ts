// Moved (src/lib/content/moved.ts): /worship/order is now /worship-team/order. Permanent, query kept.
import { redirect } from '@sveltejs/kit';
import { worshipMovedTo } from '#lib/content/moved.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, worshipMovedTo('order', url.search));
};
