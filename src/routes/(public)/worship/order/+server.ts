// Moved: the worship order is now the service page's Order tab (src/lib/old-addresses.ts), straight
// there (never through /worship-team/order, which forwards too). Permanent, query kept.
import { redirect } from '@sveltejs/kit';
import { sundayForward } from '#lib/old-addresses.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, sundayForward(url.search, 'order'));
};
