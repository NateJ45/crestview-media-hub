// Moved: the Team page is now Tools and settings, and its people are under Services
// (src/lib/old-addresses.ts). One hop, query kept. Temporary (307): the browser must never keep it,
// so this address can be used again.
import { redirect } from '@sveltejs/kit';
import { teamForward } from '#lib/old-addresses.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	redirect(307, teamForward(url.search));
};
