// "Mentions and replies" (docs/REFERENCE.md "Team chat"): the person's own, each re-checked by room access.
import { env } from 'cloudflare:workers';
import { mentionHref, mentionsAndReplies, viewerOf } from '#lib/server/chat.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('chat:rooms');
	const items = await mentionsAndReplies(env.DB, viewerOf(locals), { limit: 50 });
	return { items: items.map((i) => ({ ...i, href: mentionHref(i) })) };
};
