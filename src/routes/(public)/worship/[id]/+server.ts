// Moved (src/lib/content/moved.ts): /worship/<file id> is now /worship-team/<file id>, the link in
// old emails. Permanent, query kept; the static `order` and `news` routes win over this one.
import { redirect } from '@sveltejs/kit';
import { worshipMovedTo } from '#lib/content/moved.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url, params }) => {
	redirect(308, worshipMovedTo(params.id, url.search));
};
