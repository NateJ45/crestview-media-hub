// "Threads" (chat parity package 4): the reply threads the person follows (they started them,
// replied, or chose to), newest activity first, each room re-checked by its own door.
import { env } from 'cloudflare:workers';
import { followedThreads, viewerOf } from '#lib/server/chat.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('chat:rooms');
	return { threads: await followedThreads(env.DB, viewerOf(locals), { limit: 40 }) };
};
