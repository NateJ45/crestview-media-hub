// Moved: the AV crew is now the service page's People tab (src/lib/old-addresses.ts). Permanent, one hop, query kept. A form posted here by a
// page that was open during the switch lands on the new page (303).
import { redirect } from '@sveltejs/kit';
import { bandCrewForward } from '#lib/old-addresses.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	redirect(308, bandCrewForward());
};
export const POST: RequestHandler = () => {
	redirect(303, bandCrewForward());
};
