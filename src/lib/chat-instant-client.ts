// The page's one room memory (src/lib/chat-instant.ts has the rules). Browser only: on the
// server this module holds nothing and every call is a no-op, so nothing is ever shared between
// two people's requests.
import { browser } from '$app/env';
import { invalidate } from '$app/navigation';
import { createRoomMemory, type RoomPageLike } from '#lib/chat-instant.js';
import { createExtras } from '#lib/chat-extras.js';
import type { Reply } from '#lib/chat-client.svelte.js';
import { roomHref } from '#lib/chat-ui.js';

/** The page load's dependency: `invalidate(ROOM_DEP)` reads the open room's details again. */
export const ROOM_DEP = 'chat:room';

export type RoomReply = Reply & { info?: RoomPageLike };

/** The room on screen, from the address (the load's own url is where it is going). */
export function roomOnScreen(): string | null {
	if (!browser) return null;
	const m = /^\/my\/chat\/r\/([^/]+)\/?$/.exec(location.pathname);
	try {
		return m ? decodeURIComponent(m[1]) : null;
	} catch {
		return null;
	}
}

const refresh = (id: string) => {
	if (roomOnScreen() === id) void invalidate(ROOM_DEP);
};

export const roomMemory = browser
	? createRoomMemory<RoomReply>({
			fetch: (input, init) => fetch(input, init),
			now: () => Date.now(),
			onFresh: refresh,
			onGone: refresh
		})
	: null;

/** What a room shows around its messages, remembered the same way (chat-extras.ts). */
export const roomExtras = browser
	? createExtras({ fetch: (input, init) => fetch(input, init), now: () => Date.now() })
	: null;

/** A room id from one of Chat's own links, else null. */
export function roomOfLink(el: Element | null): string | null {
	const a = el?.closest?.('a[href^="/my/chat/r/"]');
	const href = a?.getAttribute('href');
	if (!href) return null;
	try {
		const id = decodeURIComponent(href.slice('/my/chat/r/'.length).split(/[/?#]/)[0]);
		return id && roomHref(id).length <= 200 ? id : null;
	} catch {
		return null;
	}
}
