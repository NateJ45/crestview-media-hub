// Which sections of the service page's column this person folded or opened by hand. Kept in D1
// (`nav_groups` as `service:<section>`, POST `/my/nav/group`), never in the browser; what they
// changed since the page was opened is held here, as the frame's copy is only read once a visit.
import { page } from '$app/state';
import type { ColumnId } from '#lib/service-column.js';

let changed = $state<Partial<Record<ColumnId, boolean>>>({});

/** Open or shut by hand, or undefined when they never touched it. */
export function chosenOpen(id: ColumnId): boolean | undefined {
	const stored = (page.data as { navGroups?: Record<string, boolean> }).navGroups ?? {};
	return changed[id] ?? stored[`service:${id}`];
}

export function keepOpen(id: ColumnId, open: boolean): void {
	changed = { ...changed, [id]: open };
	void fetch('/my/nav/group', {
		method: 'POST',
		// Finishes even when the next tap leaves the page.
		keepalive: true,
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ group: `service:${id}`, open })
	}).catch(() => {});
}
