// "Mark as read" and "Mark unread" on a conversation row show at once (DESIGN.md "Saves that
// show at once"): one shared overlay, so the rail and the Messages list both draw the new
// count before the hub answers. RoomActions sets it; the lists read rows through `withMarks`.
import { Overlay } from '#lib/forms/overlay.svelte.js';

/** Room id to the unread count to show while a read mark is on its way (0 read, 1 unread). */
export const roomMarks = new Overlay<number>();

/** The rows as they should be drawn: a room being marked wears its new count. */
export function withMarks<T extends { id: string; unread: number }>(rows: readonly T[]): T[] {
	return rows.map((r) =>
		roomMarks.has(r.id) ? { ...r, unread: roomMarks.shown(r.id, r.unread) } : r
	);
}
