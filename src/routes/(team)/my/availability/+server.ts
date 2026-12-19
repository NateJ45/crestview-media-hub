// Moved: days away are pressed on the month on My Schedule (src/lib/old-addresses.ts). Permanent, one
// hop. A form posted here by a page that was open during the switch lands on the month (303).
import { redirect } from '@sveltejs/kit';
import { awayForward } from '#lib/old-addresses.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(308, awayForward(url.search));
};
export const POST: RequestHandler = ({ url }) => {
	redirect(303, awayForward(url.search));
};
