// The Chat place (README "Team chat", DESIGN.md "Chat"): the room list for the sidebar, the team
// emoji and GIF shelf, and the person's recent emoji. 404 while teamChat is off, for a young person
// while chatMinors is off, and for anyone chat is not open to (`listRooms` says null).
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { gifSearchOn } from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { listRooms, listShelf, recentEmoji, viewerOf } from '#lib/server/chat.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'chat.read', url);
	depends('chat:rooms');
	const viewer = viewerOf(locals);
	const list = await listRooms(env.DB, viewer);
	if (!list) error(404, 'Not found');
	const [shelf, recent] = await Promise.all([listShelf(env.DB), recentEmoji(env.DB, viewer)]);
	// GIF search shows only with the switch on AND the Giphy key set (the endpoint checks both too).
	const gifSearch = !!env.GIPHY_API_KEY && gifSearchOn(await getHubSettings(env.DB));
	return { chatRooms: list, shelf, recentEmoji: recent, gifSearch };
};
