// The order of service planned in the hub: the one writer of `service_orders` (migration 0235,
// docs/SERVICE-PAGE-PLAN.md section 4) and its readers. A working copy (`items`) is seen only by
// editors; what a leader shares (`shared_items`) is what every reader of `loadOrder`, the live run
// and the choir and band emails get. An unshared copy is invisible to every reader here: they all
// ask for `shared_items IS NOT NULL`. Never lyrics (#lib/service-order.ts has no field for them).
//
// Every write is `UPDATE ... WHERE version = ?`: a stale one changes nothing and says who changed
// it (`staleWords`). Archive, never delete. Audit rows carry ids only. Nothing here sends mail.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'worship.manage').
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
	if (had) {
		const r = await db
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
			)
			.run();
		if (!r.meta.changes) return { ok: false, problem: 'exists' };
	} else {
		try {
			await db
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
				)
				.run();
		} catch {
			// Two people pressed "Plan this order" together: the second finds it already there.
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
	const r = await db
		.prepare(
			`UPDATE service_orders SET items = ?, version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(
			JSON.stringify(checked.items),
			nowIso(now),
			input.by,
			input.serviceId,
			input.service,
			input.expectedVersion
		)
		.run();
	if (!r.meta.changes) return stale(db, input.serviceId, input.service);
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
	const r = await db
		.prepare(
			`UPDATE service_orders SET shared_items = items, shared_at = ?, shared_by = ?,
			   version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(at, input.by, at, input.by, input.serviceId, input.service, input.expectedVersion)
		.run();
	if (!r.meta.changes) return stale(db, input.serviceId, input.service);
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
	const r = await db
		.prepare(
			`UPDATE service_orders SET shared_items = NULL, shared_at = NULL, shared_by = NULL,
			   version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(at, input.by, input.serviceId, input.service, input.expectedVersion)
		.run();
	if (!r.meta.changes) return stale(db, input.serviceId, input.service);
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
	const r = await db
		.prepare(
			`UPDATE service_orders SET archived_at = ?, version = version + 1, updated_at = ?, updated_by = ?
			 WHERE service_id = ? AND service = ? AND version = ? AND archived_at IS NULL`
		)
		.bind(at, at, input.by, input.serviceId, input.service, input.expectedVersion)
		.run();
	if (!r.meta.changes) return stale(db, input.serviceId, input.service);
	await audit(db, input.by, 'order.archive', {
		serviceId: input.serviceId,
		service: input.service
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
				`SELECT o.service_id, o.service, o.shared_items, o.shared_at, s.date FROM service_orders o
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
			}>();
		const rows = results ?? [];
		const shared = await withKeys(db, rows);
		const dates = new Map(rows.map((r) => [`${r.service_id}|${r.service}`, r.date]));
		return shared.map((o) => ({ ...o, date: dates.get(`${o.serviceId}|${o.service}`)! }));
	} catch {
		return [];
	}
}
