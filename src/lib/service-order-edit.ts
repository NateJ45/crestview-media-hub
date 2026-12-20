// The order editor's own rules (docs/SERVICE-PAGE-PLAN.md section 4 "How it looks", slice 8).
// Pure, so the editor, the server and the specs share them: what the page is given, moving a row
// by button or keyboard, lengths typed as minutes, and the running time. Never lyrics: an item is
// still only the one-line fields of #lib/service-order.ts.
import { newOrderItemId } from './order-doc.js';
import { lengthWords, parseLength } from './lengths.js';
import type { LeftLine } from './order-from-doc.js';
import type { OrderSource, ServiceItem } from './service-order.js';
import type { EditorSend, OrderMail } from './order-send.js';

export { lengthWords, parseLength };

/** Where "Plan this order" can start from: the four sources, and empty. */
export type StartSource = OrderSource | 'blank';

export interface StartChoice {
	source: StartSource;
	/** "The file that came in", "Usual order", "Copy last week's", "Start empty". */
	label: string;
	/** One quiet line: "Came on 12 December. 2 lines could not be placed, check them." */
	detail: string;
	/** Items it would start with. */
	count: number;
	/** The first few titles, so the choice is plain before it is made. */
	peek: string[];
}

/** One service's order as the editor sees it. The working copy is here only for editors. */
export interface EditorOrder {
	items: ServiceItem[];
	version: number;
	/** Shown on the page (what everyone reads), and when. */
	sharedAt: string | null;
	/** The working copy differs from what the page shows. */
	changedSinceShared: boolean;
	source: OrderSource;
	updatedAt: string;
	/** First name of whoever saved last. */
	updatedBy: string;
}

/** The document behind an order (order-from-doc.ts): what waits beside it and what a newer one says. */
export interface EditorFile {
	docId: string;
	receivedAt: string;
	/** A computer picked the items out of it. */
	byAi: boolean;
	/** Lines that could not be placed, and the ids of those a leader left out. */
	left: LeftLine[];
	dropped: string[];
	/** Read before lines were kept in words: only how many. */
	uncounted: number;
	/** A newer document's differences, each in plain words; empty when there is nothing to decide. */
	changes: { key: string; words: string[] }[];
}

export interface EditorSetlistSong {
	id: number;
	title: string;
	songKey: string;
}

export interface EditorService {
	/** `${serviceId}|${service}`: one per order. */
	key: string;
	serviceId: string;
	/** The catalogue id, or `special`. */
	service: string;
	title: string;
	/** "9:00 am", or null when the service has no time (a special). */
	time: string | null;
	/** Minutes after midnight the service starts, for the running time; null without a time. */
	startAt: number | null;
	/** The band service this order sits beside, when the band plays it (for "Add to the setlist"). */
	bandKey: string | null;
	/** The band's setlist for it: a song on it shows the setlist's key. */
	setlist: EditorSetlistSong[];
	/** Null until someone presses "Plan this order". */
	order: EditorOrder | null;
	starts: StartChoice[];
	/** The document the order was taken from or a newer one; null when there is none. */
	file: EditorFile | null;
	/** The latest send that was not cancelled (slice 9), or null. */
	send: EditorSend | null;
}

/** The editor's part of the Order tab: only for `worship.manage`, and never on a past date. */
export interface OrderEditorData {
	services: EditorService[];
	/** The hub's song list (titles only), for picking a song. */
	songs: { id: string; title: string }[];
	/** First names suggested for "Who leads it". */
	people: string[];
	/** May put a song on the band's setlist (`band.manage`). */
	setlistEdit: boolean;
	/** Email for the order: on (a sender, MAIL_ORDER "on", the leaders' switch), why not, and test mode. */
	mail: OrderMail;
}

export const editorKey = (serviceId: string, service: string) => `${serviceId}|${service}`;

/** A new, empty item in a section ("Spoken", no length). The title is filled in the panel. */
export function blankItem(section: string, make: () => string = newOrderItemId): ServiceItem {
	return {
		id: make(),
		section: section || 'Worship',
		title: '',
		kind: 'talk',
		who: '',
		length: 0,
		notes: {},
		cues: {},
		songId: null,
		songKey: '',
		setlistId: null
	};
}

/** The items that are drawn (removed ones stay in the list, folded away, so Undo can put them back). */
export const liveItems = (items: readonly ServiceItem[]) => items.filter((i) => !i.archived);

/**
 * Moves an item one place up or down among the drawn items (removed ones are skipped over), as
 * if section names were rows of their own: the first item of a section moved up crosses its
 * section name and becomes the last item of the section above (it keeps its place, only its
 * section changes); one more press swaps it with that item. Down works the same way. Top and
 * Bottom move it to the very start or end, into the first or last section. Returns a copy of the
 * same list when it cannot move.
 */
export function moveItem(
	items: readonly ServiceItem[],
	id: string,
	dir: 'up' | 'down' | 'top' | 'bottom'
): ServiceItem[] {
	const live = liveItems(items);
	const at = live.findIndex((i) => i.id === id);
	const removed = items.filter((i) => i.archived);
	if (at < 0) return [...items];
	const moved = live[at];
	const out = [...live];
	if (dir === 'top' || dir === 'bottom') {
		const edge = dir === 'top' ? 0 : live.length - 1;
		if (edge === at) return [...items];
		out.splice(at, 1);
		const section = live[edge].section;
		if (dir === 'top') out.unshift({ ...moved, section });
		else out.push({ ...moved, section });
		return [...out, ...removed];
	}
	const to = dir === 'up' ? at - 1 : at + 1;
	if (to < 0 || to >= live.length) return [...items];
	const near = live[to];
	if (near.section !== moved.section) out[at] = { ...moved, section: near.section };
	else [out[at], out[to]] = [near, moved];
	// Removed items keep their places at the end, so Undo finds them.
	return [...out, ...removed];
}

/**
 * Drops an item before `beforeId` (null: at the very end), as a drag does. The item takes the
 * section of the item it lands before (or of the last item, at the end), so a drop across a
 * section name moves it into that section. Removed items stay at the end. Returns a copy of the
 * same list when nothing would change.
 */
export function moveItemTo(
	items: readonly ServiceItem[],
	id: string,
	beforeId: string | null
): ServiceItem[] {
	const live = liveItems(items);
	const at = live.findIndex((i) => i.id === id);
	if (at < 0 || beforeId === id) return [...items];
	const rest = live.filter((i) => i.id !== id);
	const to = beforeId === null ? rest.length : rest.findIndex((i) => i.id === beforeId);
	if (to < 0) return [...items];
	const moved = live[at];
	const section = (rest[to] ?? rest[rest.length - 1])?.section ?? moved.section;
	const out = [...rest];
	out.splice(to, 0, section === moved.section ? moved : { ...moved, section });
	if (out.every((i, n) => i === live[n])) return [...items];
	return [...out, ...items.filter((i) => i.archived)];
}

/** Alt with an arrow moves the row (Alt with Home or End: to the top or the bottom); else null. */
export function moveKey(e: {
	key: string;
	altKey: boolean;
	ctrlKey?: boolean;
	metaKey?: boolean;
}): 'up' | 'down' | 'top' | 'bottom' | null {
	if (!e.altKey || e.ctrlKey || e.metaKey) return null;
	if (e.key === 'ArrowUp') return 'up';
	if (e.key === 'ArrowDown') return 'down';
	if (e.key === 'Home') return 'top';
	if (e.key === 'End') return 'bottom';
	return null;
}

/** Puts a new item in after `afterId` (or at the end), in that item's section. */
export function insertAfter(
	items: readonly ServiceItem[],
	afterId: string | null,
	item: ServiceItem
): ServiceItem[] {
	const live = liveItems(items);
	const at = afterId ? live.findIndex((i) => i.id === afterId) : -1;
	const where = at < 0 ? live.length : at + 1;
	const out = [...live];
	out.splice(where, 0, item);
	return [...out, ...items.filter((i) => i.archived)];
}

/** A total in words: "1 h 4 min", "45 min", "0 min". */
export function totalWords(secs: number): string {
	const mins = Math.round(secs / 60);
	const h = Math.floor(mins / 60);
	const m = mins % 60;
	return h ? `${h} h ${m} min` : `${m} min`;
}

/** Minutes after midnight as a clock: "9:04 am". Seconds are dropped. */
export function clockWords(minutes: number): string {
	const total = Math.floor(minutes) % (24 * 60);
	const h = Math.floor(total / 60);
	const m = total % 60;
	const h12 = h % 12 === 0 ? 12 : h % 12;
	return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

/** "9:00 am" to minutes after midnight; null when it is not a time. */
export function minutesOf(words: string | null | undefined): number | null {
	const m = words ? /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec(words.trim()) : null;
	if (!m) return null;
	const h = Number(m[1]) % 12;
	return h * 60 + Number(m[2]) + (/pm/i.test(m[3] ?? '') ? 12 * 60 : 0);
}

/**
 * Each drawn item's start, worked out and never stored: the service time plus the lengths before
 * it ("9:04 am"), or the offset from the start ("+4:30") when the service has no time.
 */
export function runningTimes(
	items: readonly ServiceItem[],
	startAt: number | null
): Map<string, string> {
	const out = new Map<string, string>();
	let secs = 0;
	for (const i of liveItems(items)) {
		out.set(
			i.id,
			startAt === null ? `+${lengthWords(secs) || '0:00'}` : clockWords(startAt + secs / 60)
		);
		secs += i.length;
	}
	return out;
}

/** Total length of the drawn items, in seconds. */
export const totalLength = (items: readonly ServiceItem[]) =>
	liveItems(items).reduce((n, i) => n + i.length, 0);

/** The sections in order of first use, for the section field's suggestions. */
export const sectionsOf = (items: readonly ServiceItem[]) => [
	...new Set(liveItems(items).map((i) => i.section))
];

/**
 * An order's items for another service or a template: what it is made of, without who leads each
 * item or where they stand, its place on a band setlist, or its ties to another order or file.
 */
export const itemsToCopy = (items: unknown): ServiceItem[] =>
	(Array.isArray(items) ? (items as ServiceItem[]) : [])
		.filter((i) => i && !i.archived)
		.map(({ from: _from, twin: _twin, where: _where, ...i }) => ({
			...i,
			who: '',
			setlistId: null
		}));
