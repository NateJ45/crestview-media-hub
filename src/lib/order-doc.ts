// The usual order of service as an editable document (kind `order`, one slug per service;
// docs/CONTENT-PLAN.md phase 2, DESIGN.md "How to add a new editable thing"). Pure: no server
// imports, so the editor screen and the readers share every rule here and it is unit-tested.
//
// Stored shape (`meta`): a flat list of items, each with a permanent id, its section's name, a
// title, a kind and a short cue per job. Sections are runs of items with the same section name.
// Archived items stay in the list with `archived: true` (archive, never delete) and are never
// shown. Which jobs a service has stays in code (content/order.ts `jobs`).
//
// Ids (the checklist assignStepIds rule): items of the code order get their old position as
// their id ("0", "1", ...), so anything that named an item by its place keeps meaning the same
// item; new items get a fresh id that can never look like a number. A live run copies the whole
// order when it starts (live_runs.order_json) and moves by guarded index, so an edit never
// changes a run already going: it applies from the next run.
import { isFirstService, serviceIds, serviceName } from './catalog.js';
import { KINDS, ORDERS, type Cues, type ItemKind, type ServiceOrder } from './content/order.js';
import { LENGTH_MAX, lengthWords, parseLength } from './lengths.js';
import type { JobTone, ServiceName } from './team.js';

export const ORDER_KIND = 'order';
export const ORDER_SERVICES = ['Traditional', 'Contemporary'] as const satisfies ServiceName[];

export const ORDER_LIMITS = { items: 40, title: 80, section: 40, cue: 100, meta: 20_000 };

/** The permanent slug of a service's usual order: "traditional". */
export const orderSlug = (service: ServiceName) => service.toLowerCase();

/** The service a usual-order slug names: the first two, or any other service type by its key. */
export function serviceFromOrderSlug(slug: string): ServiceName | null {
	return (
		ORDER_SERVICES.find((s) => orderSlug(s) === slug) ??
		serviceIds().find((id) => !isFirstService(id) && orderSlug(id) === slug) ??
		null
	);
}

export const orderTitle = (service: ServiceName) => `Usual order: ${serviceName(service)}`;

export interface OrderMetaItem {
	id: string;
	section: string;
	title: string;
	kind: ItemKind;
	cues: Cues;
	/** Seconds it usually takes; left out when nobody has said. */
	length?: number;
	archived?: boolean;
}

export interface OrderMeta {
	items: OrderMetaItem[];
}

/** Ids: letters, numbers and hyphens. Position ids ("0".."39") come only from the code order. */
const ID_RE = /^[A-Za-z0-9-]{1,64}$/;
const POSITION_RE = /^\d+$/;

/** An item id as the stored lists spell it (also read by service-order.ts). */
export const isItemId = (v: unknown): v is string => typeof v === 'string' && ID_RE.test(v);

/** The jobs an order's cues may name: the code order's, else the four AV jobs (added services). */
export const orderJobs = (service: ServiceName): JobTone[] =>
	ORDERS[service]?.jobs ? [...ORDERS[service].jobs] : ['sound', 'pp', 'stream', 'cam'];

export function newOrderItemId(): string {
	return 'o' + globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

/** The code order with every item's id set to its position (the import rule). */
export function withPositionIds(order: ServiceOrder): ServiceOrder {
	let n = 0;
	return {
		...order,
		sections: order.sections.map((s) => ({
			...s,
			items: s.items.map((i) => ({ ...i, id: i.id ?? String(n++) }))
		}))
	};
}

/** The code default for a service, with position ids. */
export function defaultOrder(service: ServiceName): ServiceOrder {
	// A service type with no code order (an added one) starts empty: its usual order is the leader's.
	return withPositionIds(ORDERS[service] ?? { service, jobs: orderJobs(service), sections: [] });
}

/** The order as stored meta (what a first save starts from). */
export function metaFromOrder(order: ServiceOrder): OrderMeta {
	const o = withPositionIds(order);
	return {
		items: o.sections.flatMap((s) =>
			s.items.map((i) => ({
				id: i.id!,
				section: s.title,
				title: i.title,
				kind: i.kind,
				cues: { ...i.cues },
				...(i.length ? { length: i.length } : {})
			}))
		)
	};
}

const isKind = (v: unknown): v is ItemKind => KINDS.some((k) => k.key === v);
const str = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

/** One editor row: the item with a field per job's cue (`cue_sound`...), as ListEditor holds it. */
export type OrderRow = {
	id: string;
	archived?: boolean;
	section: string;
	title: string;
	kind: string;
	/** As typed: "4" or "4:30" minutes. */
	length?: string;
} & Partial<Record<`cue_${JobTone}`, string>>;

export const cueKey = (j: JobTone) => `cue_${j}` as const;

export function rowsFromMeta(meta: OrderMeta, jobs: JobTone[]): OrderRow[] {
	return meta.items.map((i) => {
		const row: OrderRow = {
			id: i.id,
			section: i.section,
			title: i.title,
			kind: i.kind,
			length: lengthWords(i.length ?? 0),
			...(i.archived ? { archived: true } : {})
		};
		for (const j of jobs) row[cueKey(j)] = i.cues[j] ?? '';
		return row;
	});
}

export type OrderCheck =
	| { ok: true; meta: OrderMeta }
	| { ok: false; message: string; problems: Record<string, Record<string, string>> };

/**
 * Checks what the editor sent (rows, or stored meta items) for one service and returns clean
 * meta. Ids are kept when they are well formed and not repeated; a missing, repeated or
 * position-looking id that the document did not already have gets a fresh one. Cues for jobs
 * the service does not have are dropped.
 */
export function checkOrder(
	service: ServiceName,
	raw: unknown,
	known: Iterable<string> = [],
	make: () => string = newOrderItemId
): OrderCheck {
	const jobs = orderJobs(service);
	const had = new Set(known);
	const problems: Record<string, Record<string, string>> = {};
	if (!Array.isArray(raw))
		return { ok: false, message: 'The list did not arrive. Reload and try again.', problems };
	if (raw.length > ORDER_LIMITS.items)
		return {
			ok: false,
			message: `An order can have up to ${ORDER_LIMITS.items} items, archived ones included.`,
			problems
		};
	const used = new Set<string>();
	const items: OrderMetaItem[] = [];
	for (const r of raw) {
		const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>;
		let id = typeof o.id === 'string' ? o.id : '';
		if (!ID_RE.test(id) || used.has(id) || (POSITION_RE.test(id) && !had.has(id))) id = make();
		used.add(id);
		const bad = (k: string, m: string) => ((problems[id] ??= {})[k] = m);
		const section = str(o.section);
		const title = str(o.title);
		const kind = o.kind;
		const archived = o.archived === true;
		if (!section) bad('section', 'Say which part of the service this is in.');
		else if (section.length > ORDER_LIMITS.section)
			bad('section', `Keep it under ${ORDER_LIMITS.section} characters.`);
		if (!title) bad('title', 'Give the item a name.');
		else if (title.length > ORDER_LIMITS.title)
			bad('title', `Keep it under ${ORDER_LIMITS.title} characters.`);
		if (!isKind(kind)) bad('kind', 'Pick what kind of item this is.');
		const cues: Cues = {};
		const src = (o.cues && typeof o.cues === 'object' ? o.cues : {}) as Record<string, unknown>;
		for (const j of jobs) {
			const c = str(o[cueKey(j)] ?? src[j]);
			if (c.length > ORDER_LIMITS.cue)
				bad(cueKey(j), `Keep it under ${ORDER_LIMITS.cue} characters.`);
			else if (c) cues[j] = c;
		}
		// The editor sends what was typed; a stored copy holds seconds.
		const length = typeof o.length === 'number' ? o.length : parseLength(str(o.length));
		if (length === null || !Number.isInteger(length) || length < 0 || length > LENGTH_MAX)
			bad('length', 'Give minutes, like 4 or 4:30, up to 120.');
		items.push({
			id,
			section,
			title,
			kind: isKind(kind) ? kind : 'talk',
			cues,
			...(length ? { length } : {}),
			...(archived ? { archived: true } : {})
		});
	}
	if (Object.keys(problems).length)
		return {
			ok: false,
			message: 'Some items need a look. The problems are beside them.',
			problems
		};
	if (!items.some((i) => !i.archived))
		return { ok: false, message: 'Keep at least one item in the order.', problems };
	const meta = { items };
	if (JSON.stringify(meta).length > ORDER_LIMITS.meta)
		return { ok: false, message: 'That is too long to save. Make some cues shorter.', problems };
	return { ok: true, meta };
}

/**
 * A stored order as the shape every screen reads, or null when it is not usable (bad shape, or
 * nothing left once archived items are dropped): readers then use the code order.
 */
export function orderFromMeta(service: ServiceName, meta: unknown): ServiceOrder | null {
	const items = (
		meta && typeof meta === 'object' ? (meta as { items?: unknown }).items : null
	) as unknown;
	const ids = Array.isArray(items)
		? items.map((i) => (i && typeof i === 'object' ? String((i as { id?: unknown }).id ?? '') : ''))
		: [];
	const checked = checkOrder(service, items, ids, () => 'x-invalid');
	if (!checked.ok || checked.meta.items.some((i) => i.id === 'x-invalid')) return null;
	const sections: ServiceOrder['sections'] = [];
	for (const i of checked.meta.items) {
		if (i.archived) continue;
		const last = sections[sections.length - 1];
		const item = {
			id: i.id,
			title: i.title,
			kind: i.kind,
			cues: i.cues,
			...(i.length ? { length: i.length } : {})
		};
		if (last && last.title === i.section) last.items.push(item);
		else sections.push({ title: i.section, items: [item] });
	}
	return { service, jobs: orderJobs(service), sections };
}

export type UsualOrders = Record<ServiceName, ServiceOrder>;

/** The code orders, with ids: what every reader falls back to. */
export function defaultOrders(): UsualOrders {
	return { Traditional: defaultOrder('Traditional'), Contemporary: defaultOrder('Contemporary') };
}

/** How long the order page keeps saying what changed after a publish. */
export const ORDER_CHANGE_DAYS = 7;

/**
 * The "Changed: ..." line on the AV order page (flow audit package 5, Round 2 finding 16): the
 * words the leader gave when publishing the usual order, for a week after. A publish with no
 * words, or an older one, says nothing.
 */
export function orderChange(
	rev: { note: string; at: string } | null,
	today: string,
	days = ORDER_CHANGE_DAYS
): { note: string; at: string } | null {
	const note = rev?.note.trim() ?? '';
	if (!rev || !note) return null;
	const age = (Date.parse(`${today}T12:00:00Z`) - Date.parse(rev.at)) / 86_400_000;
	return age <= days ? { note, at: rev.at } : null;
}
