// The Chat place's front door. On a phone it is the room list (the layout draws it); from 1024px
// the room list sits beside "Mentions and replies", so this loads those too.
import { env } from 'cloudflare:workers';
import { mentionHref, mentionsAndReplies, viewerOf } from '#lib/server/chat.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, depends }) => {
	depends('chat:rooms');
	const items = await mentionsAndReplies(env.DB, viewerOf(locals), { limit: 50 });
	return { items: items.map((i) => ({ ...i, href: mentionHref(i) })) };
};
