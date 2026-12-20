// The order of service as a hub-planned list (docs/SERVICE-PAGE-PLAN.md section 4, slice 7). Pure:
// no server imports, so the editor, the readers and the writer share every rule here and it is
// unit-tested. One service's order is one JSON list of items (`service_orders.items`, the working
// copy; `shared_items`, what everyone reads once a leader shares it).
//
// Never lyrics: every field is one line with a limit and the checker drops line breaks, so there
// is nowhere to put a verse. A song is its title and key, nothing else.
import { KINDS, type Cues, type ItemKind, type ServiceOrder } from './content/order.js';
import { isItemId, newOrderItemId } from './order-doc.js';
import type { JobTone, ServiceName } from './team.js';

export const SERVICE_ORDER_LIMITS = {
	items: 40,
	title: 80,
	section: 40,
	who: 60,
	where: 60,
	note: 200,
	cue: 100,
	/** Seconds: two hours. The editor types minutes. */
	length: 7200,
	json: 40_000
};

export const NOTE_TEAMS = ['av', 'worship', 'creative'] as const;
export type NoteTeam = (typeof NOTE_TEAMS)[number];

/** Where a working copy was started from (`service_orders.source`). */
export const ORDER_SOURCES = ['usual', 'document', 'plan', 'copy'] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];
export const isOrderSource = (v: unknown): v is OrderSource =>
	ORDER_SOURCES.includes(v as OrderSource);

/** The catalogue id of a service, or this word for a one-off with no type of its own. */
export { SPECIAL_SERVICE } from './catalog.js';

const CUE_JOBS: JobTone[] = ['sound', 'pp', 'stream', 'cam', 'photo', 'video'];

/** A musical key as people write it: C, F#, Bb, Am, C#m (the band setlist's rule, band-setlist.ts). */
const KEY_RE = /^[A-G][#b]?m?$/;
export const cleanSongKey = (v: string): string | null => {
	const k = v.trim();
	return k === '' || KEY_RE.test(k) ? k : null;
};

export interface ServiceItem {
	id: string;
	section: string;
	title: string;
	kind: ItemKind;
	/** Who leads it: free text, 60 characters. */
	who: string;
	/** Where they stand or it happens ("Pulpit"); left out when nothing says. */
	where?: string;
	/** Seconds, 0 when not given. */
	length: number;
	/** One line per team. Empty teams are left out. */
	notes: Partial<Record<NoteTeam, string>>;
	/** Booth cues per job. */
	cues: Cues;
	/** The song from `songs` (its text id), when one was picked. */
	songId: string | null;
	/** The key typed or picked. Not used while `setlistId` is set and the row is still on the setlist. */
	songKey: string;
	/** The `band_setlist` row this song is, when it is on the band's setlist: the key is read from it. */
	setlistId: number | null;
	/** The same item in another service of the day carries the same `twin` ("9:00, 11:00 or both"). */
	twin?: string;
	/** The line of the document it was placed from (order-from-doc.ts), so the line stops waiting. */
	from?: string;
	archived?: boolean;
}

export type ServiceItemsCheck =
	| { ok: true; items: ServiceItem[] }
	| { ok: false; message: string; problems: Record<string, Record<string, string>> };

/** One line: line breaks and runs of spaces become one space. */
const oneLine = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

const isKind = (v: unknown): v is ItemKind => KINDS.some((k) => k.key === v);

const wholeNumber = (v: unknown): number | null => {
	if (v === undefined || v === null || v === '') return 0;
	const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.trim()) : NaN;
	return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/** A `songs.id`: short lowercase letters and digits (licensing.ts makes them). */
const SONG_ID_RE = /^[a-z0-9]{1,40}$/;
const songIdOf = (v: unknown): string | null =>
	typeof v === 'string' && SONG_ID_RE.test(v) ? v : null;

const positiveId = (v: unknown): number | null => {
	if (v === undefined || v === null || v === '') return null;
	const n = typeof v === 'number' ? v : Number(v);
	return Number.isInteger(n) && n > 0 ? n : null;
};

/**
 * Checks a list (what the editor sent, or a stored one) and returns clean items. Ids are kept when
 * well formed and not repeated, else made. Teams, jobs and fields that do not exist are dropped;
 * a field that is too long or wrong is a problem beside its item, never silently cut. A share
 * (`requireItems`) needs at least one item left once removed ones are not counted.
 */
export function checkServiceItems(
	raw: unknown,
	opts: { make?: () => string; requireItems?: boolean } = {}
): ServiceItemsCheck {
	const make = opts.make ?? newOrderItemId;
	const problems: Record<string, Record<string, string>> = {};
	const L = SERVICE_ORDER_LIMITS;
	if (!Array.isArray(raw))
		return { ok: false, message: 'The list did not arrive. Reload and try again.', problems };
	if (raw.length > L.items)
		return {
			ok: false,
			message: `An order can have up to ${L.items} items, removed ones included.`,
			problems
		};
	const used = new Set<string>();
	const items: ServiceItem[] = [];
	for (const r of raw) {
		const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
		let id = isItemId(o.id) ? o.id : '';
		if (!id || used.has(id)) id = make();
		used.add(id);
		const bad = (k: string, m: string) => ((problems[id] ??= {})[k] = m);
		const short = (k: string, v: string, max: number) => {
			if (v.length > max) bad(k, `Keep it under ${max} characters.`);
		};
		const section = oneLine(o.section);
		const title = oneLine(o.title);
		if (!section) bad('section', 'Say which part of the service this is in.');
		else short('section', section, L.section);
		if (!title) bad('title', 'Give the item a name.');
		else short('title', title, L.title);
		if (!isKind(o.kind)) bad('kind', 'Pick what kind of item this is.');
		const who = oneLine(o.who);
		short('who', who, L.who);
		const where = oneLine(o.where);
		short('where', where, L.where);
		const length = wholeNumber(o.length);
		if (length === null || length > L.length)
			bad('length', 'Give the length in minutes, up to 120.');
		const notes: ServiceItem['notes'] = {};
		const noteSrc = (o.notes && typeof o.notes === 'object' ? o.notes : {}) as Record<
			string,
			unknown
		>;
		for (const t of NOTE_TEAMS) {
			const n = oneLine(noteSrc[t]);
			if (n.length > L.note) bad(`note_${t}`, `Keep it under ${L.note} characters.`);
			else if (n) notes[t] = n;
		}
		const cues: Cues = {};
		const cueSrc = (o.cues && typeof o.cues === 'object' ? o.cues : {}) as Record<string, unknown>;
		for (const j of CUE_JOBS) {
			const c = oneLine(cueSrc[j]);
			if (c.length > L.cue) bad(`cue_${j}`, `Keep it under ${L.cue} characters.`);
			else if (c) cues[j] = c;
		}
		const key = cleanSongKey(oneLine(o.songKey));
		if (key === null) bad('songKey', 'A key looks like G, Bb, F#m or C.');
		const songId = songIdOf(o.songId);
		const setlistId = positiveId(o.setlistId);
		if (o.songId !== undefined && o.songId !== null && o.songId !== '' && songId === null)
			bad('songId', 'That song did not match the list.');
		items.push({
			id,
			section,
			title,
			kind: isKind(o.kind) ? o.kind : 'talk',
			who,
			...(where ? { where } : {}),
			length: length ?? 0,
			notes,
			cues,
			songId,
			songKey: key ?? '',
			setlistId,
			...(isItemId(o.twin) ? { twin: o.twin } : {}),
			...(isItemId(o.from) ? { from: o.from } : {}),
			...(o.archived === true ? { archived: true } : {})
		});
	}
	if (Object.keys(problems).length)
		return {
			ok: false,
			message: 'Some items need a look. The problems are beside them.',
			problems
		};
	if (opts.requireItems && !items.some((i) => !i.archived))
		return { ok: false, message: 'Keep at least one item in the order.', problems };
	if (JSON.stringify(items).length > L.json)
		return { ok: false, message: 'That is too long to save. Make some notes shorter.', problems };
	return { ok: true, items };
}

/** A stored list read back, or null when it is not usable (bad shape): readers then use the next source. */
export function parseStoredItems(json: string | null | undefined): ServiceItem[] | null {
	if (!json) return null;
	try {
		const c = checkServiceItems(JSON.parse(json), { make: () => 'x-invalid' });
		if (!c.ok || c.items.some((i) => i.id === 'x-invalid')) return null;
		return c.items;
	} catch {
		return null;
	}
}

/**
 * One truth for a song's key: while the item points at a row still on the band's setlist the key
 * is that row's (`setlistKeys`: setlist id to key), else the key stored on the item.
 */
export function songKeyOf(item: ServiceItem, setlistKeys: ReadonlyMap<number, string>): string {
	if (item.setlistId !== null && setlistKeys.has(item.setlistId))
		return setlistKeys.get(item.setlistId) ?? '';
	return item.songKey;
}

/** Setlist ids a list names (so a reader can look their keys up in one query). */
export const setlistIdsOf = (items: readonly ServiceItem[]): number[] => [
	...new Set(items.filter((i) => !i.archived && i.setlistId !== null).map((i) => i.setlistId!))
];

/**
 * The list as the shape every screen reads (`ServiceOrder`): sections are runs of items with one
 * section name, removed items are left out, keys follow the setlist. `jobs` is the service's job
 * list, so the cue picker and the live run see the same jobs as for any other order.
 */
export function orderFromItems(
	service: ServiceName,
	jobs: JobTone[],
	items: readonly ServiceItem[],
	setlistKeys: ReadonlyMap<number, string> = new Map()
): ServiceOrder {
	const sections: ServiceOrder['sections'] = [];
	for (const i of items) {
		if (i.archived) continue;
		const key = i.kind === 'song' ? songKeyOf(i, setlistKeys) : '';
		const item = {
			id: i.id,
			title: i.title,
			kind: i.kind,
			cues: { ...i.cues },
			...(i.who ? { who: i.who } : {}),
			...(i.where ? { where: i.where } : {}),
			...(i.length ? { length: i.length } : {}),
			...(key ? { key } : {}),
			...(Object.keys(i.notes).length ? { notes: { ...i.notes } } : {})
		};
		const last = sections[sections.length - 1];
		if (last && last.title === i.section) last.items.push(item);
		else sections.push({ title: i.section, items: [item] });
	}
	return { service, jobs, sections };
}

/**
 * A usual (or any) order as a starting list: one item per item, section by section, ids kept when
 * well formed. Used by "Plan this order" for the usual order and "Copy another date".
 */
export function itemsFromOrder(
	order: ServiceOrder,
	make: () => string = newOrderItemId
): ServiceItem[] {
	const used = new Set<string>();
	return order.sections.flatMap((s) =>
		s.items.map((i): ServiceItem => {
			let id = isItemId(i.id) ? i.id : '';
			if (!id || used.has(id)) id = make();
			used.add(id);
			const where = oneLine(i.where).slice(0, SERVICE_ORDER_LIMITS.where);
			return {
				id,
				section: s.title.slice(0, SERVICE_ORDER_LIMITS.section),
				title: i.title.slice(0, SERVICE_ORDER_LIMITS.title),
				kind: isKind(i.kind) ? i.kind : 'talk',
				who: (i.who ?? '').replace(/\s+/g, ' ').trim().slice(0, SERVICE_ORDER_LIMITS.who),
				...(where ? { where } : {}),
				length: i.length && i.length <= SERVICE_ORDER_LIMITS.length ? Math.round(i.length) : 0,
				notes: {},
				cues: { ...i.cues },
				songId: null,
				songKey: '',
				setlistId: null
			};
		})
	);
}

/** Titles and keys of the songs in a list, in order: what a short email line needs. */
export function songLines(
	items: readonly ServiceItem[],
	setlistKeys: ReadonlyMap<number, string> = new Map()
): { title: string; key: string }[] {
	return items
		.filter((i) => !i.archived && i.kind === 'song' && i.title)
		.map((i) => ({ title: i.title, key: songKeyOf(i, setlistKeys) }));
}

/** Every item's title, with its key for a song, in order: the short order a weekly email carries. */
export function orderLines(
	items: readonly ServiceItem[],
	setlistKeys: ReadonlyMap<number, string> = new Map()
): { title: string; key: string }[] {
	return items
		.filter((i) => !i.archived && i.title)
		.map((i) => ({ title: i.title, key: i.kind === 'song' ? songKeyOf(i, setlistKeys) : '' }));
}

/** "Pat changed this a minute ago. Load their version." (the stale write's words). */
export function staleWords(first: string, at: string, now: Date = new Date()): string {
	const mins = Math.max(0, Math.round((now.getTime() - Date.parse(at)) / 60_000));
	const when =
		mins < 1
			? 'just now'
			: mins === 1
				? 'a minute ago'
				: mins < 60
					? `${mins} minutes ago`
					: mins < 120
						? 'an hour ago'
						: mins < 1440
							? `${Math.round(mins / 60)} hours ago`
							: 'a day or more ago';
	return `${first || 'Someone'} changed this ${when}. Load their version.`;
}
