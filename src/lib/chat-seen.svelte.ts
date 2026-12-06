// The room list's unread counts while someone moves between rooms (docs/REFERENCE.md "Team chat",
// "Instant room switching").
//
// The counts come with the Chat layout's data, and re-reading that data is a SvelteKit
// invalidation: while one is in the air, a click on another room has to wait for it. So:
//   - the room this person has just read shows no count at once, from this page's own note
//     (`quietUnread`), without asking the hub;
//   - the list is read again only once they have settled (`RAIL_QUIET_MS` after the last read,
//     and after the pointer last moved onto a room link), at most every `RAIL_EVERY_MS`.
// A note is only a stand-in: it is dropped when list data arrives well after the hub accepted the
// read, since that data already has the true count. Nothing here is stored or sent.
import { SvelteMap } from 'svelte/reactivity';
import { invalidate } from '$app/navigation';

export const RAIL_QUIET_MS = 2000;
export const RAIL_EVERY_MS = 10_000;
/** List data that lands this long after a read was accepted was read after it. */
const SETTLED_MS = 1500;

/** Room id to when the hub accepted the read (null: sent, not yet answered). */
const seen = new SvelteMap<string, number | null>();
let timer: ReturnType<typeof setTimeout> | undefined;
let last = 0;

function soon() {
	clearTimeout(timer);
	const wait = Math.max(RAIL_QUIET_MS, last + RAIL_EVERY_MS - Date.now());
	timer = setTimeout(() => {
		timer = undefined;
		last = Date.now();
		void invalidate('chat:rooms');
	}, wait);
}

/** A read marker is on its way for this room: its count goes now. */
export function roomReading(id: string) {
	if (seen.get(id) !== null) seen.set(id, null);
}

/** The hub accepted it: read the list again once this person has settled. */
export function roomRead(id: string) {
	seen.set(id, Date.now());
	soon();
}

/** The pointer is on a room link: a refresh that is waiting waits a little longer. */
export function railHold() {
	if (timer !== undefined) soon();
}

/** New list data arrived: drop the notes it has caught up with. */
export function railSettled() {
	const now = Date.now();
	for (const [id, at] of seen) if (at !== null && now - at > SETTLED_MS) seen.delete(id);
}

/** The list with no count on rooms this person has just read. */
export function quietUnread<T extends { id: string; unread: number }>(list: T[]): T[] {
	return list.map((r) => (r.unread && seen.has(r.id) ? { ...r, unread: 0 } : r));
}
