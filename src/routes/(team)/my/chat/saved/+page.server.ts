// "Saved messages" (docs/REFERENCE.md "Team chat"): the person's own list, each message checked
// again by its room's door (`listSaved`). Nothing is shown for a room that has closed to them.
import { env } from 'cloudflare:workers';
import { viewerOf } from '#lib/server/chat.js';
import { listSaved } from '#lib/server/chat-notify.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('chat:saved');
	return { saved: await listSaved(env.DB, viewerOf(locals)) };
};
