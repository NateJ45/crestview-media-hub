// Moved: the setlists are now the service page's Order tab (src/lib/old-addresses.ts). Permanent, one hop, query kept. A form posted here by a
// page that was open during the switch lands on the new page (303).
import { redirect } from '@sveltejs/kit';
import { sundayForward } from '#lib/old-addresses.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, sundayForward(url.search, 'order'));
};
export const POST: RequestHandler = ({ url }) => {
	redirect(303, sundayForward(url.search, 'order'));
};
