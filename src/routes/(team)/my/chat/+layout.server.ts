// The Chat place (README "Team chat", DESIGN.md "Chat"): the room list for the sidebar, the team
// emoji and GIF shelf, and the person's recent emoji. 404 while teamChat is off, for a young person
// while chatMinors is off, and for anyone chat is not open to (`listRooms` says null).
// Voice (README "Team chat", "Voice"): only while chatVoice is on, the Realtime secrets are set and
// this person has chat.voice; `voice.rooms` are the listed rooms with a call (team rooms, Leaders,
// open Sunday crews). /my/chat/voice re-checks each room on every call.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { gifSearchOn } from '#lib/hub-settings.js';
import { requireCan } from '#lib/server/guards.js';
import { getHubSettings } from '#lib/server/hub-settings.js';
import { listRooms, listShelf, recentEmoji, viewerOf } from '#lib/server/chat.js';
import { RESTING_WORDS, isVoiceKind, voiceStatus } from '#lib/server/chat-voice.js';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'chat.read', url);
	depends('chat:rooms');
	const viewer = viewerOf(locals);
	const list = await listRooms(env.DB, viewer);
	if (!list) error(404, 'Not found');
	const [shelf, recent, vs] = await Promise.all([
		listShelf(env.DB),
		recentEmoji(env.DB, viewer),
		voiceStatus(env.DB, env, viewer)
	]);
	// GIF search shows only with the switch on AND the Giphy key set (the endpoint checks both too).
	const gifSearch = !!env.GIPHY_API_KEY && gifSearchOn(await getHubSettings(env.DB));
	const voice = vs.on
		? {
				rooms: list.rooms
					.filter((r) => isVoiceKind(r.kind) && (!r.sunday || r.sunday.phase === 'open'))
					.map((r) => r.id),
				resting: vs.resting ? RESTING_WORDS : null
			}
		: null;
	return { chatRooms: list, shelf, recentEmoji: recent, gifSearch, voice };
};
