// The usual order of service in D1 (kind `order`, slugs `traditional` and `contemporary`;
// #lib/order-doc.ts has the shape and the rules). Readers get `getUsualOrders`: the published
// copy where one is usable, else the code order, and it never throws, so a screen is never
// empty. Editing: `saveOrder` changes the working copy only; publishing makes it what the
// order page, This Sunday and the NEXT live run use. A run already going keeps its own copy.
//
// These helpers do not check who is asking: routes call requireCan(locals, 'order.edit').
import {
	ORDER_KIND,
	ORDER_SERVICES,
	checkOrder,
	defaultOrder,
	defaultOrders,
	metaFromOrder,
	orderChange,
	orderFromMeta,
	orderSlug,
	orderTitle,
	type OrderMeta,
	type UsualOrders
} from '#lib/order-doc.js';
import type { ServiceOrder } from '#lib/content/order.js';
import type { ServiceName } from '#lib/team.js';
import {
	BUILT_IN_NOTE,
	archive,
	unarchive,
	createDocument,
	getBySlug,
	getPublished,
	listRevisions,
	saveDraft,
	type Doc,
	type DocResult
} from './documents.js';

/** One service's usual order as readers see it. Never throws. */
export async function getUsualOrder(db: D1Database, service: ServiceName): Promise<ServiceOrder> {
	try {
		const live = await getPublished(db, ORDER_KIND, orderSlug(service));
		return (live && orderFromMeta(service, live.meta)) ?? defaultOrder(service);
	} catch {
		return defaultOrder(service);
	}
}

/**
 * The usual order of any service type by its key (usual orders by service type, slice 7 of
 * docs/SERVICE-PAGE-PLAN.md). The first two fall back to the code order. Any other type has only
 * what a leader saved and published at `/admin/content/order`: null when there is none, so
 * "Plan this order" starts from "Copy another date" or empty. Never throws.
 */
export async function getUsualOrderFor(
	db: D1Database,
	service: ServiceName
): Promise<ServiceOrder | null> {
	if ((ORDER_SERVICES as readonly string[]).includes(service)) return getUsualOrder(db, service);
	try {
		const live = await getPublished(db, ORDER_KIND, orderSlug(service));
		return (live && orderFromMeta(service, live.meta)) ?? null;
	} catch {
		return null;
	}
}

/** Both services' usual orders. Never throws. */
export async function getUsualOrders(db: D1Database): Promise<UsualOrders> {
	try {
		const [t, c] = await Promise.all(ORDER_SERVICES.map((s) => getUsualOrder(db, s)));
		return { Traditional: t, Contemporary: c };
	} catch {
		return defaultOrders();
	}
}

/** The editor's view: the document with its working copy, or null if nobody has saved yet. */
export function getOrderDoc(db: D1Database, service: ServiceName): Promise<Doc | null> {
	return getBySlug(db, ORDER_KIND, orderSlug(service));
}

/** What the editor opens with: the working copy when it is usable, else the code order. */
export function metaOfDoc(service: ServiceName, doc: Doc | null): OrderMeta {
	if (doc) {
		const items = (doc.meta as { items?: unknown }).items;
		const ids = Array.isArray(items)
			? items.map((i) => String((i as { id?: unknown })?.id ?? ''))
			: [];
		const c = checkOrder(service, items, ids);
		if (c.ok) return c.meta;
	}
	return metaFromOrder(defaultOrder(service));
}

/** Every id this order has ever used (any revision, plus the code positions): kept on save. */
export async function knownIds(
	db: D1Database,
	service: ServiceName,
	doc: Doc | null
): Promise<Set<string>> {
	const ids = new Set(metaFromOrder(defaultOrder(service)).items.map((i) => i.id));
	if (!doc) return ids;
	const add = (meta: unknown) => {
		const items = (meta as { items?: unknown } | null)?.items;
		if (Array.isArray(items)) for (const i of items) if (typeof i?.id === 'string') ids.add(i.id);
	};
	add(doc.meta);
	for (const r of await listRevisions(db, doc.id)) add(r.meta);
	return ids;
}

export type OrderSave =
	| DocResult
	| {
			ok: false;
			problem: 'invalid';
			message: string;
			problems: Record<string, Record<string, string>>;
	  };

/**
 * Checks the rows and saves the working copy (creating the document on the first save).
 * Readers and live runs see nothing until it is published.
 */
export async function saveOrder(
	db: D1Database,
	service: ServiceName,
	rows: unknown,
	note: string,
	by: string,
	expectedUpdatedAt?: string
): Promise<OrderSave> {
	let doc = await getOrderDoc(db, service);
	const checked = checkOrder(service, rows, await knownIds(db, service, doc));
	if (!checked.ok)
		return {
			ok: false,
			problem: 'invalid',
			message: checked.message,
			problems: checked.problems
		};
	if (!doc) {
		const made = await createDocument(
			db,
			{
				kind: ORDER_KIND,
				slug: orderSlug(service),
				title: orderTitle(service),
				meta: { ...metaFromOrder(defaultOrder(service)) }
			},
			by,
			new Date(),
			BUILT_IN_NOTE
		);
		if (!made.ok) return made;
		doc = made.doc;
		expectedUpdatedAt = undefined;
	}
	return saveDraft(
		db,
		doc.id,
		{ title: orderTitle(service), meta: { ...checked.meta }, note, expectedUpdatedAt },
		by
	);
}

/** Back to the built-in order: hides the document (kept with every version). */
export async function archiveOrder(
	db: D1Database,
	service: ServiceName,
	by: string
): Promise<DocResult> {
	const doc = await getOrderDoc(db, service);
	if (!doc) return { ok: false, problem: 'not-found' };
	return archive(db, doc.id, by);
}

/** Bring an archived order back. */
export async function unarchiveOrder(
	db: D1Database,
	service: ServiceName,
	by: string
): Promise<DocResult> {
	const doc = await getOrderDoc(db, service);
	if (!doc) return { ok: false, problem: 'not-found' };
	return unarchive(db, doc.id, by);
}

/**
 * Each usual order's last publish note while it is recent (`orderChange`): the AV order page
 * says "Changed: Welcome moved up". One read per service; a failure says nothing.
 */
export async function recentOrderChanges(
	db: D1Database,
	today: string
): Promise<Partial<Record<ServiceName, { note: string; at: string }>>> {
	const out: Partial<Record<ServiceName, { note: string; at: string }>> = {};
	await Promise.all(
		ORDER_SERVICES.map(async (s) => {
			try {
				const r = await db
					.prepare(
						`SELECT r.note, r.edited_at AS at FROM document_revisions r
						 JOIN documents d ON d.id = r.document_id
						 WHERE d.kind = ? AND d.slug = ? AND d.status = 'published' AND r.action = 'publish'
						 ORDER BY r.id DESC LIMIT 1`
					)
					.bind(ORDER_KIND, orderSlug(s))
					.first<{ note: string; at: string }>();
				const c = orderChange(r ?? null, today);
				if (c) out[s] = c;
			} catch {
				// Nothing to say.
			}
		})
	);
	return out;
}
