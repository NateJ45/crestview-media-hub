// The order of a message's right-click menu and long-press sheet (chat parity package 2,
// DESIGN.md "Chat: the message list"): quick reactions first, then Reply, Reply in thread and
// Forward; Copy text and Copy link; Save, Pin and Mark unread from here; Edit; whatever else a
// room offers (leaders' items, shortcuts); Report; and the danger items last (`menuGroups` moves
// those). Kept apart from the component so the order is one list with one spec.

export const MENU_FORWARD = ['Forward'] as const;
export const MENU_COPIES = ['Copy text', 'Copy link to message'] as const;
export const MENU_KEEP = [
	'Save message',
	'Remove from saved',
	'Remind me',
	'Pin to the room',
	'Unpin',
	'Mark unread from here'
] as const;
export const MENU_EDITS = ['Edit', 'See earlier words'] as const;
export const MENU_REPORT = ['Report to the leaders'] as const;

/** Sort a message's items into the groups of its menu. Anything unnamed lands in `rest`. */
export function messageMenuGroups<T extends { label: string }>(all: readonly T[]) {
	const used = new Set<string>();
	const pick = (labels: readonly string[]) => {
		const out = all.filter((i) => labels.includes(i.label));
		for (const i of out) used.add(i.label);
		return out;
	};
	const forward = pick(MENU_FORWARD);
	const copies = pick(MENU_COPIES);
	const keep = pick(MENU_KEEP);
	const edits = pick(MENU_EDITS);
	const report = pick(MENU_REPORT);
	return { forward, copies, keep, edits, rest: all.filter((i) => !used.has(i.label)), report };
}
