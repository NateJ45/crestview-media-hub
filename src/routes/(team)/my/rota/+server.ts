// Moved: this address is now Many weeks (src/lib/old-addresses.ts). Permanent, one hop, query kept. A form posted here by a
// page that was open during the switch lands on the new page (303).
import { redirect } from '@sveltejs/kit';
import { rotaForward } from '#lib/old-addresses.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, rotaForward(url.search));
};
export const POST: RequestHandler = ({ url }) => {
	redirect(303, rotaForward(url.search));
};
