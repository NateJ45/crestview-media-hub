// Moved (src/lib/content/moved.ts): a permanent redirect that keeps the query.
import { redirect } from '@sveltejs/kit';
import { movedTo } from '#lib/content/moved.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, movedTo('/get-involved', url.search));
};
