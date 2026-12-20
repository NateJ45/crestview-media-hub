// The always ready row at the end of an order (docs/FEATURE-RULES.md "Order"): what a leader types,
// read as an item. "5:00 Welcome" is a five minute item; s, m or h and a space first make a song,
// media or a heading. Pure.
import type { ItemKind } from './content/order.js';
import { blankItem, parseLength, type EditorSetlistSong } from './service-order-edit.js';
import type { ServiceItem } from './service-order.js';

export type TypedKind = 'item' | 'song' | 'media' | 'heading';
export const TYPED_KINDS: { key: TypedKind; label: string; code: string }[] = [
	{ key: 'item', label: 'Item', code: '' },
	{ key: 'song', label: 'Song', code: 's' },
	{ key: 'media', label: 'Media', code: 'm' },
	{ key: 'heading', label: 'Heading', code: 'h' }
];

export interface Typed {
	kind: TypedKind;
	/** Seconds, 0 when none was typed. */
	length: number;
	title: string;
}

const CODE: Record<string, TypedKind> = { s: 'song', m: 'media', h: 'heading' };

const CLOCK = /^(\d{1,3}:[0-5]\d) /;

/**
 * A code at the front of what is typed ("s ", or "5:00 s "): the kind it picks and the text with
 * the code taken out, so the row can show the kind at once. Null when there is none.
 */
export function takeCode(text: string): { kind: TypedKind; text: string } | null {
	const t = text.trimStart();
	const clock = CLOCK.exec(t)?.[0] ?? '';
	const rest = t.slice(clock.length).trimStart();
	const code = /^([smh]) /i.exec(rest);
	return code ? { kind: CODE[code[1].toLowerCase()], text: clock + rest.slice(2) } : null;
}

/**
 * Reads one typed line. A length and a code may come in either order, each once, at the front.
 * A kind already picked is kept, and then a letter at the front is only part of the name.
 */
export function readTyped(text: string, picked: TypedKind = 'item'): Typed {
	let rest = text.replace(/\s+/g, ' ').trimStart();
	const code = picked === 'item' ? takeCode(rest) : null;
	if (code) rest = code.text;
	// Only a clock reads as a length ("5:00"), so "23 Psalm" keeps its number.
	const clock = CLOCK.exec(rest);
	const length = clock ? parseLength(clock[1]) : null;
	if (clock && length !== null) rest = rest.slice(clock[0].length);
	return { kind: code?.kind ?? picked, length: length ?? 0, title: rest.trim() };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A song by its title: the hub's song list and the band's setlist, when the title is on them. */
export function songLinks(
	title: string,
	songs: readonly { id: string; title: string }[],
	setlist: readonly EditorSetlistSong[]
): Pick<ServiceItem, 'songId' | 'setlistId'> {
	return {
		songId: songs.find((s) => same(s.title, title))?.id ?? null,
		setlistId: setlist.find((s) => same(s.title, title))?.id ?? null
	};
}

/** The item a typed line makes (a heading makes none: it names the part that follows). */
export function typedItem(
	t: Typed,
	section: string,
	songs: readonly { id: string; title: string }[] = [],
	setlist: readonly EditorSetlistSong[] = []
): ServiceItem {
	const kind: ItemKind = t.kind === 'song' ? 'song' : t.kind === 'media' ? 'media' : 'talk';
	return {
		...blankItem(section),
		title: t.title,
		length: t.length,
		kind,
		...(kind === 'song' ? songLinks(t.title, songs, setlist) : {})
	};
}

/** Gives the run of items that starts at `id` (to the end of its part) another heading. */
export function renameSection(
	items: readonly ServiceItem[],
	id: string,
	section: string
): ServiceItem[] {
	const name = section.replace(/\s+/g, ' ').trim();
	const live = items.filter((i) => !i.archived);
	const at = live.findIndex((i) => i.id === id);
	if (at < 0 || !name) return [...items];
	const was = live[at].section;
	let end = at;
	while (end < live.length && live[end].section === was) end++;
	const run = new Set(live.slice(at, end).map((i) => i.id));
	return items.map((i) => (run.has(i.id) ? { ...i, section: name } : i));
}

/** Puts an item in just before `beforeId`, or at the end when it is null. */
export function insertBefore(
	items: readonly ServiceItem[],
	beforeId: string | null,
	item: ServiceItem
): ServiceItem[] {
	const live = items.filter((i) => !i.archived);
	const at = beforeId ? live.findIndex((i) => i.id === beforeId) : -1;
	const out = [...live];
	out.splice(at < 0 ? live.length : at, 0, item);
	return [...out, ...items.filter((i) => i.archived)];
}
