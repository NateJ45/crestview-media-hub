// /worship is reserved for a future public page. Until it exists, a TEMPORARY redirect (307, so
// it can become the page later) to the signed-in workspace at /worship-team. See moved.ts.
import { redirect } from '@sveltejs/kit';
import { worshipRootTo } from '#lib/content/moved.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(307, worshipRootTo(url.search));
};
