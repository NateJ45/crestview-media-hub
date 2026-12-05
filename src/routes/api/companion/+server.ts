// Desktop companion feed (docs/REFERENCE.md "Desktop companion"): four numbers for one member's desktop
// console, behind `Authorization: Bearer <COMPANION_TOKEN>` (constant time). Counts and a time
// only, never a name. Read only, never cached, no CORS (a desktop app, not a browser page).
import { env } from 'cloudflare:workers';
import { companionResponse } from '#lib/server/companion.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = ({ request }) =>
	companionResponse(request, {
		DB: env.DB,
		COMPANION_TOKEN: env.COMPANION_TOKEN,
		COMPANION_MEMBER: env.COMPANION_MEMBER
	});
