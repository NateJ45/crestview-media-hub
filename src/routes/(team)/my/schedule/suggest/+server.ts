// What the Suggestions panel on Many weeks opens with, read only when it opens (docs/REFERENCE.md
// "Draft rota helper"): who the helper would put on each open job in the next `?weeks=` (4, 8 or
// 12), and why. `rota.draft`, the old Draft rota page's own capability; nothing is written here.
// Accepting is the page's `suggestAccept` action. Never cached.
import { json } from '@sveltejs/kit';
import { suggestions } from '#lib/server/draft-route.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ locals, url }) =>
	json(await suggestions(locals, url), { headers: { 'cache-control': 'private, no-store' } });
