// The rules file a signed-out public page's `Speculation-Rules` header names (src/lib/speculation.ts).
// The same for everyone and free of any person's data, so the edge keeps it (a `public` file,
// docs/REFERENCE.md "Edge cache") and browsers keep it for an hour.
import { SPECULATION_TYPE, speculationRules } from '#lib/speculation.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = () =>
	new Response(JSON.stringify(speculationRules()), {
		headers: {
			'content-type': SPECULATION_TYPE,
			'cache-control': 'public, max-age=3600'
		}
	});
