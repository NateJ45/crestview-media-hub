// The planner's document as the order (docs/FEATURE-RULES.md "The document as the order"): the one
// writer of `service_order_docs`. A document that comes in for a date with no order makes one, as a
// leaders' draft; for a date that has one it only offers what it says differently. It never fills
// over an order, never shows one and never tells anyone: "Show on the page" stays a leader's press.
//
// The rules are pure (#lib/order-from-doc.ts). These helpers do not check who is asking: the
// document's own import and the order's actions do.
import {
	docChanges,
	docChangeWords,
	orderFromDoc,
	type DocChange,
	type DocLine,
	type DocOrder
} from '#lib/order-from-doc.js';
import { orderJobs } from '#lib/order-doc.js';
import type { ParsedBlocking } from '#lib/worship.js';
import type { EditorFile } from '#lib/service-order-edit.js';
import { targetsOf, type OrderTarget } from '#lib/order-targets.js';
import { servicesInRange, todayIso } from './db.js';
import { getUsualOrderFor } from './order-docs.js';
import {
	getServiceOrder,
	saveServiceOrder,
	serviceOrderHistory,
	startServiceOrder,
	type ServiceOrderRow
} from './service-orders.js';
import {
	docsForSunday,
	docsOf,
	getWorshipDoc,
	newestOrder,
	weekDocs,
	type WorshipDoc
} from './worship-docs.js';

/** Who an order the hub filled is by, in its history. */
export const FILLED_BY = 'Hub';

export interface OrderDocsRow {
	docId: string;
	base: DocLine[] | null;
	done: string[];
	dropped: string[];
	settledAt: string;
}

const list = (json: string | null): string[] => {
	try {
		const v: unknown = JSON.parse(json ?? '[]');
		return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
	} catch {
		return [];
	}
};
const linesOf = (json: string | null): DocLine[] | null => {
	try {
		const v: unknown = JSON.parse(json ?? 'null');
		return Array.isArray(v) ? (v as DocLine[]) : null;
	} catch {
		return null;
	}
};

/** What an order last took from a document; null for an order that has never been compared. */
export async function orderDocsRow(
	db: D1Database,
	serviceId: string,
	service: string
): Promise<OrderDocsRow | null> {
	const r = await db
		.prepare(
			`SELECT doc_id, base, done, dropped, settled_at FROM service_order_docs
			 WHERE service_id = ? AND service = ?`
		)
		.bind(serviceId, service)
		.first<{
			doc_id: string;
			base: string | null;
			done: string;
			dropped: string;
			settled_at: string;
		}>();
	return r
		? {
				docId: r.doc_id,
				base: linesOf(r.base),
				done: list(r.done),
				dropped: list(r.dropped),
				settledAt: r.settled_at
			}
		: null;
}

/** The order and this document agree from here on: only a newer one is compared again. */
export async function settleWithDoc(
	db: D1Database,
	t: Pick<OrderTarget, 'serviceId' | 'service'>,
	i: { docId: string; base: DocLine[] | null; by: string; keepDropped?: boolean },
	now = new Date()
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO service_order_docs (service_id, service, doc_id, base, settled_at, settled_by)
			 VALUES (?, ?, ?, ?, ?, ?)
			 ON CONFLICT (service_id, service) DO UPDATE SET doc_id = excluded.doc_id, base = excluded.base,
			   done = '[]', settled_at = excluded.settled_at, settled_by = excluded.settled_by
			   ${i.keepDropped ? '' : ", dropped = '[]'"}`
		)
		.bind(
			t.serviceId,
			t.service,
			i.docId,
			i.base ? JSON.stringify(i.base) : null,
			now.toISOString(),
			i.by
		)
		.run();
}

const rowUpdate = (
	db: D1Database,
	t: Pick<OrderTarget, 'serviceId' | 'service'>,
	column: 'done' | 'dropped',
	value: readonly string[]
) =>
	db
		.prepare(`UPDATE service_order_docs SET ${column} = ? WHERE service_id = ? AND service = ?`)
		.bind(JSON.stringify([...new Set(value)]), t.serviceId, t.service)
		.run();

/** Leaves a line that could not be placed out, or has it wait again. */
export async function dropLine(
	db: D1Database,
	t: OrderTarget,
	lineId: string,
	out: boolean
): Promise<void> {
	const row = await orderDocsRow(db, t.serviceId, t.service);
	const rest = (row?.dropped ?? []).filter((x) => x !== lineId);
	if (row) await rowUpdate(db, t, 'dropped', out ? [...rest, lineId] : rest);
}

/**
 * The document for an order: the newest one for its service (`docsOf`). A special service's own file,
 * one a leader gave to it, always comes first. Without one it takes the date's unclaimed document;
 * `sure` is false when two special services could each be meant, and then nothing is filled, shown or
 * compared by itself. `chart` is the blocking chart that goes with it, as the page reads it
 * (team-order.ts): where each person stands.
 */
export function docFor(
	t: OrderTarget,
	docs: readonly WorshipDoc[],
	targets: readonly OrderTarget[]
): { doc: WorshipDoc; sure: boolean; chart: ParsedBlocking | null } | null {
	const { own, loose, sure } = docsOf(t, docs, targets);
	const mine = newestOrder(own);
	const doc = mine ?? newestOrder(loose);
	if (!doc) return null;
	const sheet = weekDocs([...own, ...(sure ? loose : [])]).blocking?.parsed;
	const chart = doc.service === 'Traditional' && sheet?.type === 'blocking' ? sheet : null;
	return { doc, sure: !!mine || sure, chart };
}

/** A document as an order's items, with the headings and lengths of the service it is filed under. */
export async function readAsOrder(
	db: D1Database,
	doc: WorshipDoc,
	chart: ParsedBlocking | null
): Promise<DocOrder | null> {
	if (doc.parsed?.type !== 'order' || !doc.parsed.items.length) return null;
	const usual = (await getUsualOrderFor(db, doc.service).catch(() => null)) ?? {
		service: doc.service,
		jobs: orderJobs(doc.service),
		sections: []
	};
	return orderFromDoc(doc.id, doc.service, doc.parsed, usual, chart);
}

/**
 * Fills the order of the service a document is for, when nobody has started one. Never throws and
 * never stops the document being kept: the import calls it last. True when it made an order.
 */
export async function fillFromDoc(
	db: D1Database,
	docId: string,
	now = new Date()
): Promise<boolean> {
	try {
		const doc = await getWorshipDoc(db, docId);
		if (!doc || doc.status !== 'active' || doc.kind !== 'order') return false;
		if (doc.sunday < todayIso(now)) return false;
		const [docs, rows] = await Promise.all([
			docsForSunday(db, doc.sunday),
			servicesInRange(db, doc.sunday, doc.sunday)
		]);
		const targets = targetsOf(rows);
		const t = targets.find((x) => {
			const f = docFor(x, docs, targets);
			return f?.sure && f.doc.id === doc.id;
		});
		// One put away is still someone's decision: they choose where to start again.
		if (!t || (await getServiceOrder(db, t.serviceId, t.service))) return false;
		const read = await readAsOrder(db, doc, docFor(t, docs, targets)?.chart ?? null);
		if (!read) return false;
		const r = await startServiceOrder(
			db,
			{
				serviceId: t.serviceId,
				service: t.service,
				items: read.items,
				source: 'document',
				sourceRef: doc.id,
				by: FILLED_BY,
				kind: 'fill'
			},
			now
		);
		if (!r.ok) return false;
		await settleWithDoc(db, t, { docId: doc.id, base: read.lines, by: FILLED_BY }, now);
		return true;
	} catch (e) {
		console.error('order fill failed', e instanceof Error ? e.message : 'unknown');
		return false;
	}
}

/**
 * A blocking chart that came after its order was filled: where each person stands goes on it, and
 * nothing else. Only while the order is still the hub's own untouched draft; once a leader has
 * saved or shown it, nothing is changed. Never throws. True when it changed the order.
 */
export async function placesFromChart(
	db: D1Database,
	chartId: string,
	now = new Date()
): Promise<boolean> {
	try {
		const sheet = await getWorshipDoc(db, chartId);
		if (!sheet || sheet.status !== 'active' || sheet.kind !== 'blocking') return false;
		if (sheet.sunday < todayIso(now)) return false;
		const [docs, rows] = await Promise.all([
			docsForSunday(db, sheet.sunday),
			servicesInRange(db, sheet.sunday, sheet.sunday)
		]);
		const targets = targetsOf(rows);
		let any = false;
		for (const t of targets) {
			const f = docFor(t, docs, targets);
			if (!f?.sure || !f.chart) continue;
			const row = await getServiceOrder(db, t.serviceId, t.service);
			if (!row || row.archivedAt || row.sharedAt || row.updatedBy !== FILLED_BY) continue;
			if (row.source !== 'document' || row.sourceRef !== f.doc.id) continue;
			const read = await readAsOrder(db, f.doc, f.chart);
			const where = new Map(read?.items.map((i) => [i.id, i.where ?? '']));
			const items = row.items.map((i) => {
				const at = where.get(i.id);
				return at && !i.where ? { ...i, where: at } : i;
			});
			if (!read || items.every((i, n) => i === row.items[n])) continue;
			const r = await saveServiceOrder(
				db,
				{
					serviceId: t.serviceId,
					service: t.service,
					items,
					expectedVersion: row.version,
					by: FILLED_BY
				},
				now
			);
			if (!r.ok) continue;
			const settled = { docId: f.doc.id, base: read.lines, by: FILLED_BY, keepDropped: true };
			await settleWithDoc(db, t, settled, now);
			any = true;
		}
		return any;
	} catch (e) {
		console.error('order places failed', e instanceof Error ? e.message : 'unknown');
		return false;
	}
}

/**
 * What an order started from a document before lines were kept took from it: its first list beside
 * the document it names. Null when that document has been read again or sent again since.
 */
async function firstBase(
	db: D1Database,
	row: ServiceOrderRow,
	settledAt: string,
	chart: ParsedBlocking | null
): Promise<DocLine[] | null> {
	if (row.source !== 'document' || !row.sourceRef) return null;
	const doc = await getWorshipDoc(db, row.sourceRef);
	if (!doc || doc.updatedAt > settledAt) return null;
	const [read, history] = await Promise.all([
		readAsOrder(db, doc, chart),
		serviceOrderHistory(db, row.serviceId, row.service)
	]);
	const started = history.findLast((h) => h.version === 1);
	if (!read || started?.items.length !== read.lines.length) return null;
	return read.lines.map((l, n) => ({ ...l, id: started.items[n].id }));
}

export interface Compared {
	doc: WorshipDoc;
	read: DocOrder;
	changes: DocChange[];
	lines: DocLine[];
}

/** A newer document's differences for an order, less those a leader has dealt with. */
export async function compareWithDoc(
	db: D1Database,
	row: ServiceOrderRow,
	docs: OrderDocsRow | null,
	found: ReturnType<typeof docFor>
): Promise<Compared | null> {
	const settledAt = docs?.settledAt ?? row.updatedAt;
	if (!found?.sure || found.doc.updatedAt <= settledAt) return null;
	const read = await readAsOrder(db, found.doc, found.chart);
	if (!read) return null;
	const base = docs?.base ?? (await firstBase(db, row, settledAt, found.chart));
	const { changes, lines } = docChanges(base, row.items, read);
	const done = new Set(docs?.done ?? []);
	const open = changes.filter((c) => !done.has(c.key) && docChangeWords(row.items, c).length > 0);
	return { doc: found.doc, read, changes: open, lines };
}

/** The document's part of the editor: what waits beside the order, and what a newer one says. */
export async function editorFile(
	db: D1Database,
	row: ServiceOrderRow,
	found: ReturnType<typeof docFor>,
	docs: readonly WorshipDoc[]
): Promise<EditorFile | null> {
	const had = await orderDocsRow(db, row.serviceId, row.service);
	const newer = await compareWithDoc(db, row, had, found);
	// With nothing newer, the document the order was taken from (never one it was not).
	const ref = row.source === 'document' || had?.base ? had?.docId || row.sourceRef : '';
	const doc = newer?.doc ?? docs.find((d) => d.id === ref);
	const read = newer?.read ?? (doc ? await readAsOrder(db, doc, found?.chart ?? null) : null);
	if (!doc || !read || doc.parsed?.type !== 'order') return null;
	return {
		docId: doc.id,
		receivedAt: doc.receivedAt,
		byAi: doc.parsed.readBy === 'ai',
		left: read.left,
		dropped: had?.dropped ?? [],
		uncounted: doc.parsed.left ? 0 : (doc.parsed.unplaced ?? 0),
		changes: (newer?.changes ?? []).map((c) => ({
			key: c.key,
			words: docChangeWords(row.items, c)
		}))
	};
}

/** These differences are dealt with; once none is left, the order and the document are settled. */
export async function finishChanges(
	db: D1Database,
	t: OrderTarget,
	c: Compared,
	keys: readonly string[],
	by: string,
	now?: Date
): Promise<void> {
	const dealt = new Set(keys);
	const had = await orderDocsRow(db, t.serviceId, t.service);
	if (had && c.changes.some((x) => !dealt.has(x.key)))
		await rowUpdate(db, t, 'done', [...had.done, ...keys]);
	else await settleWithDoc(db, t, { docId: c.doc.id, base: c.lines, by, keepDropped: true }, now);
}
