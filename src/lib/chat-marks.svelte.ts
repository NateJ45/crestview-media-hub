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

/**
 * Rooms with unsent words in this tab's message bar, shown on the rail as a pencil at once (the
 * rail otherwise knows only what the hub said when it last listed the rooms). Memory only: the
 * words themselves are the person's draft in D1 (`saveDraft`), never here.
 */
class DraftMarks {
	private map = $state<Record<string, boolean>>({});
	set(room: string, on: boolean) {
		if (this.map[room] !== on) this.map[room] = on;
	}
	has(room: string) {
		return room in this.map;
	}
	get(room: string) {
		return !!this.map[room];
	}
}
export const draftMarks = new DraftMarks();

/** Does this room hold a draft: this tab's own view first, else what the hub listed. */
export const hasDraft = (row: { id: string; draft?: boolean }): boolean =>
	draftMarks.has(row.id) ? draftMarks.get(row.id) : !!row.draft;
