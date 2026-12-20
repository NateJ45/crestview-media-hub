// One item in more than one service of a day (docs/FEATURE-RULES.md "Order", "9:00, 11:00 or both").
// Each service keeps its own order; the same item in two of them carries one `twin` id, and that id
// alone links them (usual orders share plain ids like "0", so those never do). Pure.
import { newOrderItemId } from './order-doc.js';
import { liveItems } from './service-order-edit.js';
import { NOTE_TEAMS, type ServiceItem } from './service-order.js';

/**
 * The `twin` id an item takes when it is first put in another service: always the same for the same
 * item, and different for the plain ids ("0") that every usual order shares.
 */
export function twinIdFor(t: { serviceId: string; service: string }, itemId: string): string {
	let h = 0x811c9dc5;
	for (const c of `${t.serviceId}|${t.service}|${itemId}`)
		h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0;
	return `t${h.toString(36)}`;
}

/** The item in another service's order, or null. */
export const twinIn = (items: readonly ServiceItem[], twin: string | undefined) =>
	twin ? (items.find((i) => i.twin === twin && !i.archived) ?? null) : null;

const sameNotes = (a: ServiceItem, b: ServiceItem) =>
	NOTE_TEAMS.every((t) => (a.notes[t] ?? '') === (b.notes[t] ?? ''));

/** What a leader changed on the item between two saves: only those fields follow to its twin. */
function changedFields(was: ServiceItem, now: ServiceItem): Partial<ServiceItem> {
	const out: Partial<ServiceItem> = {};
	if (was.title !== now.title) {
		out.title = now.title;
		// A renamed song is another song, so its old link to that service's setlist goes.
		out.songId = now.songId;
		out.setlistId = null;
	}
	if (was.kind !== now.kind) {
		out.kind = now.kind;
		out.songId = now.songId;
		out.setlistId = null;
	}
	if (was.who !== now.who) out.who = now.who;
	if (was.length !== now.length) out.length = now.length;
	if (was.songKey !== now.songKey) out.songKey = now.songKey;
	if (!sameNotes(was, now)) out.notes = { ...now.notes };
	return out;
}

/**
 * The other service's list after a save here, or null when nothing there follows. Its own place,
 * part of the service and setlist link are its own; a removal never follows.
 */
export function followTwins(
	was: readonly ServiceItem[],
	now: readonly ServiceItem[],
	other: readonly ServiceItem[]
): ServiceItem[] | null {
	const before = new Map(was.map((i) => [i.id, i]));
	const patches = new Map<string, Partial<ServiceItem>>();
	for (const i of liveItems(now)) {
		const w = before.get(i.id);
		if (!i.twin || w?.twin !== i.twin) continue;
		const patch = changedFields(w, i);
		if (Object.keys(patch).length) patches.set(i.twin, patch);
	}
	let any = false;
	const out = other.map((i) => {
		const patch = i.twin && !i.archived ? patches.get(i.twin) : undefined;
		if (!patch) return i;
		any = true;
		return { ...i, ...patch };
	});
	return any ? out : null;
}

/**
 * Puts a copy of `item` in the other service's order: after the nearest item before it that is in
 * both, else at the end of the part with the same name, else last. `key` is the key it shows here.
 */
export function copyTwin(
	here: readonly ServiceItem[],
	item: ServiceItem,
	other: readonly ServiceItem[],
	key: string,
	make: () => string = newOrderItemId
): ServiceItem[] {
	const live = liveItems(other);
	// Where people stand is not copied: the other service can be in another room.
	const { from: _from, where: _where, ...shared } = item;
	const copy: ServiceItem = {
		...shared,
		id: make(),
		notes: { ...item.notes },
		cues: { ...item.cues },
		songKey: key,
		setlistId: null
	};
	const before = liveItems(here);
	let at = -1;
	for (let n = before.findIndex((i) => i.id === item.id) - 1; n >= 0 && at < 0; n--) {
		const t = before[n].twin;
		if (t) at = live.findIndex((i) => i.twin === t);
	}
	if (at >= 0) copy.section = live[at].section;
	else at = live.findLastIndex((i) => i.section === item.section);
	const out = [...live];
	out.splice(at < 0 ? live.length : at + 1, 0, copy);
	return [...out, ...other.filter((i) => i.archived)];
}
