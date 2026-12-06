// One room's page details (docs/REFERENCE.md "Team chat", "Instant room switching"). They come
// with the messages from the JSON door (/my/chat/api?room=...&info=1), where `accessForRoom`
// decides: the same plain 404 for a room that does not exist and one this person may not open.
//
// In the browser the tab's room memory (src/lib/chat-instant.ts) answers a switch to a room it
// has seen at once and asks the hub behind it, so no request stands between a click and the
// room. A room it has not seen, and any load of the room already on screen, waits for the hub.
// On the server there is no memory: every render asks the door.
import { error } from '@sveltejs/kit';
import { browser } from '$app/env';
import { roomApi } from '#lib/chat-instant.js';
import { ROOM_DEP, roomExtras, roomMemory, roomOnScreen } from '#lib/chat-instant-client.js';
import type { RoomPageData } from '#lib/server/chat-room-page.js';
import type { PageLoad } from './$types';

const OFFLINE = 'Chat did not load. Check your connection and try again.';

export const load: PageLoad = async ({ params, fetch, parent, depends }): Promise<RoomPageData> => {
	depends(ROOM_DEP);
	if (!browser || !roomMemory) {
		const res = await fetch(roomApi(params.room), { headers: { accept: 'application/json' } });
		if (res.status === 404 || res.status === 403) error(404, 'Not found');
		if (!res.ok) error(503, OFFLINE);
		const d = (await res.json()) as { info?: RoomPageData };
		if (!d.info) error(404, 'Not found');
		return d.info;
	}
	// Whose memory this is: a different person's rooms are dropped before anything is read.
	const { chatMe } = await parent();
	roomMemory.own(String(chatMe?.pid ?? ''));
	roomExtras?.own(String(chatMe?.pid ?? ''));
	const page = await roomMemory.open(params.room, roomOnScreen() !== params.room, fetch);
	if (page === 'gone') error(404, 'Not found');
	if (!page) error(503, OFFLINE);
	return page as RoomPageData;
};
