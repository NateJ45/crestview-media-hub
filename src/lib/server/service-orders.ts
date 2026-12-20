// The order of service planned in the hub: the one writer of `service_orders` (migration 0235,
// docs/SERVICE-PAGE-PLAN.md section 4) and its readers. A working copy (`items`) is seen only by
// editors; what a leader shares (`shared_items`) is what every reader of `loadOrder`, the live run
// and the choir and band emails get. An unshared copy is invisible to every reader here: they all
// ask for `shared_items IS NOT NULL`. Never lyrics (#lib/service-order.ts has no field for them).
//
// Every write is `UPDATE ... WHERE version = ?`: a stale one changes nothing and says who changed
// it (`staleWords`). Every write also records the list in `service_order_history` (0243), in the
// same batch, so an earlier version can be put back. Archive, never delete. Audit rows carry ids only. Nothing here sends mail.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'worship.manage').
import { offOn, serviceKeyOf } from '#lib/catalog.js';
import {
	checkServiceItems,
	isOrderSource,
	parseStoredItems,
	setlistIdsOf,
	type OrderSource,
	type ServiceItem
} from '#lib/service-order.js';
import { setlistKeys } from './band-setlist.js';
import { audit } from './db.js';
import type { HistoryKind } from '#lib/order-history.js';

export interface ServiceOrderRow {
	serviceId: string;
	service: string;
	/** The working copy. Editors only: never hand this to a reader. */
	items: ServiceItem[];
	/** What everyone reads; null until shared. */
	shared: ServiceItem[] | null;
	source: OrderSource;
	sourceRef: string;
	version: number;
	sharedAt: string | null;
	sharedBy: string | null;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
}

interface Row {
	service_id: string;
	service: string;
	items: string;
	shared_items: string | null;
	source: string;
	source_ref: string;
	version: number;
	shared_at: string | null;
	shared_by: string | null;
	updated_at: string;
	updated_by: string;
	archived_at: string | null;
}

const toRow = (r: Row): ServiceOrderRow => ({
	serviceId: r.service_id,
	service: r.service,
	items: parseStoredItems(r.items) ?? [],
	shared: parseStoredItems(r.shared_items),
	source: isOrderSource(r.source) ? r.source : 'usual',
	sourceRef: r.source_ref,
	version: r.version,
	sharedAt: r.shared_at,
	sharedBy: r.shared_by,
	updatedAt: r.updated_at,
	updatedBy: r.updated_by,
	archivedAt: r.archived_at
});

export type OrderWrite =
	| { ok: true; row: ServiceOrderRow }
	| {
			ok: false;
			problem: 'invalid';
			message: string;
			problems: Record<string, Record<string, string>>;
	  }
	| { ok: false; problem: 'exists' | 'not-found' }
	| { ok: false; problem: 'stale'; by: string; at: string; current: ServiceOrderRow };

const nowIso = (now?: Date) => (now ?? new Date()).toISOString();

/** One person's saves this close together are one line of the history, for an hour at most. */
const JOIN_MS = 10 * 60_000;
const JOIN_MAX_MS = 60 * 60_000;

/**
 * Runs one guarded write and records it. The history statements only find the row when the write
 * went through (it then stands at the new version with this person and time), so a stale write
 * records nothing. True when it changed the order.
 */
async function writeAndRecord(
	db: D1Database,
	write: D1PreparedStatement,
	h: Recorded
): Promise<boolean> {
	const [first] = await db.batch(withHistory(db, write, h));
	return first.meta.changes > 0;
}
interface Recorded {
	serviceId: string;
	service: string;
	version: number;
	kind: HistoryKind;
	by: string;
	at: string;
}
function withHistory(
	db: D1Database,
	write: D1PreparedStatement,
	h: Recorded
): D1PreparedStatement[] {
	const row = `FROM service_orders o WHERE o.service_id = ? AND o.service = ? AND o.version = ?
	   AND o.updated_at = ? AND o.updated_by = ?`;
	const at = Date.parse(h.at);
	const who = [h.serviceId, h.service, h.version, h.at, h.by] as const;
	const statements = [write];
	if (h.kind === 'save')
		statements.push(
			db
				.prepare(
					`UPDATE service_order_history SET version = ?, at = ?, items = (SELECT o.items ${row})
					 WHERE id = (SELECT MAX(id) FROM service_order_history WHERE service_id = ? AND service = ?)
					   AND kind = 'save' AND by_name = ? AND at >= ? AND started_at >= ?
					   AND EXISTS (SELECT 1 ${row})`
				)
				.bind(
					h.version,
					h.at,
					...who,
					h.serviceId,
					h.service,
					h.by,
					new Date(at - JOIN_MS).toISOString(),
					new Date(at - JOIN_MAX_MS).toISOString(),
					...who
				)
		);
	statements.push(
		db
			.prepare(
				`INSERT INTO service_order_history (service_id, service, version, kind, items, by_name, started_at, at)
				 SELECT o.service_id, o.service, o.version, ?, o.items, o.updated_by, o.updated_at, o.updated_at ${row}
				   AND NOT EXISTS (SELECT 1 FROM service_order_history x
				     WHERE x.service_id = o.service_id AND x.service = o.service AND x.version = o.version)`
			)
			.bind(h.kind, ...who)
	);
	return statements;
}

/** The editor's view of one service's order, archived or not; null when nothing was ever started. */
export async function getServiceOrder(
	db: D1Database,
	serviceId: string,
	service: string
): Promise<ServiceOrderRow | null> {
	const r = await db
		.prepare(`SELECT * FROM service_orders WHERE service_id = ? AND service = ?`)
		.bind(serviceId, service)
		.first<Row>();
	return r ? toRow(r) : null;
}

/** The editor's view of several services' orders in one read (the service page's editor). */
export async function serviceOrdersFor(
	db: D1Database,
	serviceIds: readonly string[]
): Promise<ServiceOrderRow[]> {
	if (!serviceIds.length) return [];
	const { results } = await db
		.prepare(
			`SELECT * FROM service_orders WHERE service_id IN (SELECT value FROM json_each(?))
			 ORDER BY service_id, service`
		)
		.bind(JSON.stringify([...new Set(serviceIds)]))
		.all<Row>();
	return (results ?? []).map(toRow);
}

/**
 * The most recent order planned for this service type before a date (shared copy first, else the
 * working copy): "Copy last week's". Archived rows are not used. Null when there is none.
 */
export async function lastOrderBefore(
	db: D1Database,
	service: string,
	date: string
): Promise<{ date: string; items: ServiceItem[] } | null> {
	const r = await db
		.prepare(
			`SELECT o.items, o.shared_items, s.date FROM service_orders o JOIN services s ON s.id = o.service_id
			 WHERE o.service = ? AND s.date < ? AND o.archived_at IS NULL
			 ORDER BY s.date DESC LIMIT 1`
		)
		.bind(service, date)
		.first<{ items: string; shared_items: string | null; date: string }>();
	if (!r) return null;
	const items = parseStoredItems(r.shared_items) ?? parseStoredItems(r.items);
	return items ? { date: r.date.slice(0, 10), items } : null;
}

/**
 * "Plan this order": makes the row, filled from the list given (the usual order, a file, a plan or
 * another date; `source` says which). Nothing is created by opening a page. An archived row is
 * started again from the new list (its version carries on); a live one answers `exists`.
 */
export async function startServiceOrder(
	db: D1Database,
	input: {
		serviceId: string;
		service: string;
		items: unknown;
		source: OrderSource;
		sourceRef?: string;
		by: string;
		/** `fill`: the hub made it from a document that came in (order-fill.ts). */
		kind?: 'start' | 'fill';
	},
	now?: Date
): Promise<OrderWrite> {
	const checked = checkServiceItems(input.items);
	if (!checked.ok)
		return { ok: false, problem: 'invalid', message: checked.message, problems: checked.problems };
	const at = nowIso(now);
	const json = JSON.stringify(checked.items);
	const had = await getServiceOrder(db, input.serviceId, input.service);
	if (had && !had.archivedAt) return { ok: false, problem: 'exists' };
	const rec = {
		serviceId: input.serviceId,
		service: input.service,
		kind: input.kind ?? ('start' as const),
		by: input.by,
		at
	};
	if (had) {
		const write = db
			.prepare(
				`UPDATE service_orders SET items = ?, shared_items = NULL, source = ?, source_ref = ?,
				   version = version + 1, shared_at = NULL, shared_by = NULL, updated_at = ?, updated_by = ?,
				   archived_at = NULL
				 WHERE service_id = ? AND service = ? AND version = ?`
			)
			.bind(
				json,
				input.source,
				input.sourceRef ?? '',
				at,
				input.by,
				input.serviceId,
				input.service,
				had.version
			);
		if (!(await writeAndRecord(db, write, { ...rec, version: had.version + 1 })))
			return { ok: false, problem: 'exists' };
	} else {
		try {
			const write = db
				.prepare(
					`INSERT INTO service_orders (service_id, service, items, source, source_ref, version, updated_at, updated_by)
					 VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
				)
				.bind(
					input.serviceId,
					input.service,
					json,
					input.source,
					input.sourceRef ?? '',
					at,
					input.by
				);
			await writeAndRecord(db, write, { ...rec, version: 1 });
		} catch (e) {
			// Two people started it together: the second finds it already there. Anything else is an error.
			if (!(await getServiceOrder(db, input.serviceId, input.service))) throw e;
			return { ok: false, problem: 'exists' };
		}
	}
	await audit(db, input.by, 'order.start', {
		serviceId: input.serviceId,
		service: input.service,
		source: input.source,
		items: checked.items.length
	});
	return { ok: true, row: (await getServiceOrder(db, input.serviceId, input.service))! };
}

/** `writeAndRecord` for a write guarded by `expectedVersion`. */
const recorded = (
	db: D1Database,
	write: D1PreparedStatement,
	i: { serviceId: string; service: string; expectedVersion: number; by: string },
	kind: HistoryKind,
	at: string
) =>
	writeAndRecord(db, write, {
		serviceId: i.serviceId,
		service: i.service,
		version: i.expectedVersion + 1,
		kind,
		by: i.by,
		at
	});

async function stale(
	db: D1Database,
	serviceId: string,
	service: string
): Promise<OrderWrite & { ok: false }> {
	const current = await getServiceOrder(db, serviceId, service);
	if (!current || current.archivedAt) return { ok: false, problem: 'not-found' };
	return { ok: false, problem: 'stale', by: current.updatedBy, at: current.updatedAt, current };
}

/**
 * Saves the working copy. `expectedVersion` is the version the editor loaded; a newer one changes
 * nothing. A shared copy is untouched: readers keep the shared list until it is shared again.
 */
export async function saveServiceOrder(
	db: D1Database,
	input: {
		serviceId: string;
		service: string;
		items: unknown;
		expectedVersion: number;
		by: string;
	},
	now?: Date
): Promise<OrderWrite> {
	const checked = checkServiceItems(input.items);
	if (!checked.ok)
		return { ok: false, problem: 'invalid', message: checked.message, problems: checked.problems };
	const at = nowIso(now);
	const write = db
		.prepare(
			`UPDATE service_orders SET items = ?, version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(
			JSON.stringify(checked.items),
			at,
			input.by,
			input.serviceId,
			input.service,
			input.expectedVersion
		);
	if (!(await recorded(db, write, input, 'save', at)))
		return stale(db, input.serviceId, input.service);
	await audit(db, input.by, 'order.save', {
		serviceId: input.serviceId,
		service: input.service,
		items: checked.items.length
	});
	return { ok: true, row: (await getServiceOrder(db, input.serviceId, input.service))! };
}

/**
 * Shares what is in the working copy (nothing else: the copy at `expectedVersion`), so every reader
 * gets it. It needs at least one item. Nothing is sent.
 */
export async function shareServiceOrder(
	db: D1Database,
	input: { serviceId: string; service: string; expectedVersion: number; by: string },
	now?: Date
): Promise<OrderWrite> {
	const row = await getServiceOrder(db, input.serviceId, input.service);
	if (!row || row.archivedAt) return { ok: false, problem: 'not-found' };
	if (row.version !== input.expectedVersion) return stale(db, input.serviceId, input.service);
	const checked = checkServiceItems(row.items, { requireItems: true });
	if (!checked.ok)
		return { ok: false, problem: 'invalid', message: checked.message, problems: checked.problems };
	const at = nowIso(now);
	const write = db
		.prepare(
			`UPDATE service_orders SET shared_items = items, shared_at = ?, shared_by = ?,
			   version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(at, input.by, at, input.by, input.serviceId, input.service, input.expectedVersion);
	if (!(await recorded(db, write, input, 'share', at)))
		return stale(db, input.serviceId, input.service);
	await audit(db, input.by, 'order.share', { serviceId: input.serviceId, service: input.service });
	return { ok: true, row: (await getServiceOrder(db, input.serviceId, input.service))! };
}

/** Takes the shared copy back: readers go to the next source at once. The working copy stays. */
export async function unshareServiceOrder(
	db: D1Database,
	input: { serviceId: string; service: string; expectedVersion: number; by: string },
	now?: Date
): Promise<OrderWrite> {
	const at = nowIso(now);
	const write = db
		.prepare(
			`UPDATE service_orders SET shared_items = NULL, shared_at = NULL, shared_by = NULL,
			   version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(at, input.by, input.serviceId, input.service, input.expectedVersion);
	if (!(await recorded(db, write, input, 'unshare', at)))
		return stale(db, input.serviceId, input.service);
	await audit(db, input.by, 'order.unshare', {
		serviceId: input.serviceId,
		service: input.service
	});
	return { ok: true, row: (await getServiceOrder(db, input.serviceId, input.service))! };
}

/** Archive (never delete): the row stays, and no reader sees it, shared or not. */
export async function archiveServiceOrder(
	db: D1Database,
	input: { serviceId: string; service: string; expectedVersion: number; by: string },
	now?: Date
): Promise<OrderWrite> {
	const at = nowIso(now);
	const write = db
		.prepare(
			`UPDATE service_orders SET archived_at = ?, version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(at, at, input.by, input.serviceId, input.service, input.expectedVersion);
	if (!(await recorded(db, write, input, 'archive', at)))
		return stale(db, input.serviceId, input.service);
	await audit(db, input.by, 'order.archive', {
		serviceId: input.serviceId,
		service: input.service
	});
	return { ok: true, row: (await getServiceOrder(db, input.serviceId, input.service))! };
}

/**
 * An order put away with "Clear this service", or brought back by its Undo with what people saw, as
 * statements of the batch that does the rest (service-acts.ts).
 */
export function putAwayOrder(
	db: D1Database,
	input: { serviceId: string; service: string; expectedVersion: number; by: string },
	kind: 'archive' | 'restore',
	at: string
): D1PreparedStatement[] {
	return withHistory(
		db,
		db
			.prepare(
				`UPDATE service_orders SET archived_at = ?1, version = version + 1, updated_at = ?2, updated_by = ?3
				 WHERE service_id = ?4 AND service = ?5 AND version = ?6`
			)
			.bind(
				kind === 'archive' ? at : null,
				at,
				input.by,
				input.serviceId,
				input.service,
				input.expectedVersion
			),
		{ ...input, version: input.expectedVersion + 1, kind, at }
	);
}

// ---------- history ----------

/** The order as it stood after one change. Leaders only, like the working copy. */
export interface OrderHistoryRow {
	id: number;
	version: number;
	kind: HistoryKind;
	items: ServiceItem[];
	by: string;
	at: string;
}

/** Most entries a history is read for: a service has a few dozen at the very most. */
const HISTORY_MAX = 200;

/** Every recorded version of one order, newest first. */
export async function serviceOrderHistory(
	db: D1Database,
	serviceId: string,
	service: string
): Promise<OrderHistoryRow[]> {
	const { results } = await db
		.prepare(
			`SELECT id, version, kind, items, by_name, at FROM service_order_history
			 WHERE service_id = ? AND service = ? ORDER BY version DESC LIMIT ${HISTORY_MAX}`
		)
		.bind(serviceId, service)
		.all<{
			id: number;
			version: number;
			kind: string;
			items: string;
			by_name: string;
			at: string;
		}>();
	return (results ?? []).map((r) => ({
		id: r.id,
		version: r.version,
		kind: r.kind as HistoryKind,
		items: parseStoredItems(r.items) ?? [],
		by: r.by_name,
		at: r.at
	}));
}

/**
 * Puts the list of one recorded version back as the working copy: itself a change in the history.
 * What the page shows stays until a leader shows it again. An order that was put away comes back as
 * a draft.
 */
export async function restoreServiceOrder(
	db: D1Database,
	input: {
		serviceId: string;
		service: string;
		historyId: number;
		expectedVersion: number;
		by: string;
	},
	now?: Date
): Promise<OrderWrite> {
	const r = await db
		.prepare(
			`SELECT items FROM service_order_history WHERE id = ? AND service_id = ? AND service = ?`
		)
		.bind(input.historyId, input.serviceId, input.service)
		.first<{ items: string }>();
	const items = parseStoredItems(r?.items);
	if (!items) return { ok: false, problem: 'not-found' };
	const at = nowIso(now);
	const write = db
		.prepare(
			`UPDATE service_orders SET items = ?, version = version + 1, updated_at = ?, updated_by = ?,
			   shared_items = CASE WHEN archived_at IS NULL THEN shared_items END,
			   shared_at = CASE WHEN archived_at IS NULL THEN shared_at END,
			   shared_by = CASE WHEN archived_at IS NULL THEN shared_by END,
			   archived_at = NULL
			 WHERE service_id = ? AND service = ? AND version = ?`
		)
		.bind(
			JSON.stringify(items),
			at,
			input.by,
			input.serviceId,
			input.service,
			input.expectedVersion
		);
	if (!(await recorded(db, write, input, 'restore', at))) {
		const current = await getServiceOrder(db, input.serviceId, input.service);
		if (!current) return { ok: false, problem: 'not-found' };
		return { ok: false, problem: 'stale', by: current.updatedBy, at: current.updatedAt, current };
	}
	await audit(db, input.by, 'order.restore', {
		serviceId: input.serviceId,
		service: input.service,
		historyId: input.historyId
	});
	return { ok: true, row: (await getServiceOrder(db, input.serviceId, input.service))! };
}

// ---------- readers: the shared copy only ----------

export interface SharedOrder {
	serviceId: string;
	service: string;
	items: ServiceItem[];
	sharedAt: string;
	/** Setlist id to the key it has now, for the songs this order points at. */
	setlistKeys: Map<number, string>;
}

async function withKeys(
	db: D1Database,
	rows: {
		service_id: string;
		service: string;
		shared_items: string | null;
		shared_at: string | null;
	}[]
): Promise<SharedOrder[]> {
	const out: Omit<SharedOrder, 'setlistKeys'>[] = [];
	for (const r of rows) {
		const items = parseStoredItems(r.shared_items);
		if (items && r.shared_at)
			out.push({ serviceId: r.service_id, service: r.service, items, sharedAt: r.shared_at });
	}
	const keys = await setlistKeys(db, [...new Set(out.flatMap((o) => setlistIdsOf(o.items)))]);
	return out.map((o) => ({ ...o, setlistKeys: keys }));
}

/**
 * The shared orders of these service ids, one query (plus one for setlist keys only when an order
 * names a setlist row). An unshared or archived copy is not here. Never throws: a read that fails
 * gives none, so every reader falls back to the file, the plan or the usual order.
 */
export async function sharedOrdersFor(
	db: D1Database,
	serviceIds: readonly string[]
): Promise<SharedOrder[]> {
	if (!serviceIds.length) return [];
	try {
		const { results } = await db
			.prepare(
				`SELECT service_id, service, shared_items, shared_at FROM service_orders
				 WHERE service_id IN (SELECT value FROM json_each(?))
				   AND shared_items IS NOT NULL AND archived_at IS NULL
				 ORDER BY service_id, service`
			)
			.bind(JSON.stringify([...new Set(serviceIds)]))
			.all<{
				service_id: string;
				service: string;
				shared_items: string | null;
				shared_at: string | null;
			}>();
		return await withKeys(db, results ?? []);
	} catch {
		return [];
	}
}

export interface SharedOrderOn extends SharedOrder {
	date: string;
}

/** Shared orders for the service days in a span (date to date, both included). Never throws. */
export async function sharedOrdersBetween(
	db: D1Database,
	from: string,
	to: string
): Promise<SharedOrderOn[]> {
	try {
		const { results } = await db
			.prepare(
				`SELECT o.service_id, o.service, o.shared_items, o.shared_at, s.date, s.special
				 FROM service_orders o
				 JOIN services s ON s.id = o.service_id
				 WHERE s.date >= ? AND s.date <= ? AND o.shared_items IS NOT NULL AND o.archived_at IS NULL
				 ORDER BY s.date, s.sort, o.service`
			)
			.bind(from, to)
			.all<{
				service_id: string;
				service: string;
				shared_items: string | null;
				shared_at: string | null;
				date: string;
				special: number;
			}>();
		const rows = (results ?? []).filter(
			(r) => r.special || !offOn(serviceKeyOf(r.service), r.date)
		);
		const shared = await withKeys(db, rows);
		const dates = new Map(rows.map((r) => [`${r.service_id}|${r.service}`, r.date]));
		return shared.map((o) => ({ ...o, date: dates.get(`${o.serviceId}|${o.service}`)! }));
	} catch {
		return [];
	}
}
