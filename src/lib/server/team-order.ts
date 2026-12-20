// The usual order page (/my/schedule/next?tab=order): the usual order per service (the published
// `order` document, else the code order: getUsualOrders in order-docs.ts), beside who is on each job this Sunday (from the rota mirror). When the
// planner's order of worship for that Sunday has come in (worship-docs.ts), its items replace
// the template for that service, with the template's cues matched per item (#lib/worship.ts).
// A Planning Center plan for that Sunday and service (planning-center.ts, only while switched
// on) wins over the planner's document; the document stays the fallback and is still shown.
import { inTimeOrder } from '#lib/service-sort.js';
import { specialName } from '#lib/service-words.js';
import type { JobTone, ServiceName } from '#lib/team.js';
import { loadThisSunday, type ThisSundayData, type TeamMember } from './team-sundays.js';
import {
	docsForSunday,
	docsOf,
	newestOrder,
	pageDocs,
	pageDocsOf,
	weekDocs,
	type PageDoc,
	type WorshipDoc
} from './worship-docs.js';
import { targetsOf } from '#lib/order-targets.js';
import { weekOrder, type ParsedBlocking, type ParsedOrder } from '#lib/worship.js';
import type { ServiceOrder } from '#lib/content/order.js';
import type { UsualOrders } from '#lib/order-doc.js';
import { getUsualOrders, recentOrderChanges } from './order-docs.js';
import { addDays, servicesInRange } from './db.js';
import { isFirstService, offOn, serviceKeyOf } from '#lib/catalog.js';
import { pcoPlansFor } from './planning-center.js';
import { planToOrder } from '#lib/planning-center.js';
import { orderJobs } from '#lib/order-doc.js';
import { orderFromItems } from '#lib/service-order.js';
import { sharedOrdersFor } from './service-orders.js';

/** An order read from somewhere else than the usual one, and what the reading left out. */
export interface WeekOrder {
	order: ServiceOrder;
	receivedAt: string;
	header: string[];
	/** Lines of the document the item reader left out (they are in its full words). */
	unplaced: number;
	/** The AI fallback picked these items out (worship-ai.ts): the page says "check it". */
	byAi: boolean;
	/** Where the items came from: a shared hub order, the planner's document, or a Planning Center plan. */
	from: 'hub' | 'document' | 'planning-center';
}

export interface OrderPageData {
	/** The next service day, or null when the rota has nothing coming. */
	date: string | null;
	/** This Sunday's team for each service; null when that service has no row that day. */
	teams: Record<ServiceName, TeamMember[] | null>;
	/** Services you serve that day, Traditional first when both. */
	served: ServiceName[];
	/** Your jobs that day. */
	mine: JobTone[];
	/** The usual order per service (published copy over the code order): what shows when no week order came. */
	usual: UsualOrders;
	/** This Sunday's order per service, read from the order of worship; absent = the usual order. */
	week: Partial<Record<ServiceName, WeekOrder>>;
	/**
	 * Each special service's own files on the day, by row id, and the order read from them: only its
	 * own (`docsOf`), never an ordinary service's, and never one that could be another special's.
	 */
	specials: Record<string, { read: WeekOrder | null; docs: PageDoc[] }>;
	/**
	 * Shared hub orders (service-orders.ts) for the day's services that `week` does not carry: added
	 * services and specials, keyed by service id and then service. Live and choir readers take
	 * nothing from it. An order a leader has not shared is never here.
	 */
	hub: Record<string, Record<string, { order: ServiceOrder; sharedAt: string }>>;
	/**
	 * This Sunday's documents per service with their full words (the order, the blocking chart,
	 * any other sheet), whether or not a run of service was read from them: the planner's
	 * document is always on the page. Empty when nothing has come in.
	 */
	docs: Record<ServiceName, PageDoc[]>;
	/** The Traditional blocking chart for that Sunday, when one came and could be read. */
	blocking: { chart: ParsedBlocking; receivedAt: string; id: string } | null;
	/** Services whose order of worship came in for that Sunday but could not be read. */
	unread: ServiceName[];
	/** The leader's words from a recent publish of the usual order, per service ("Changed: ..."). */
	changed: Partial<Record<ServiceName, { note: string; at: string }>>;
	/**
	 * The special service's name when the day holds nothing else: it has its own order (from
	 * its documents) or none, never the usual Sunday's. Null on an ordinary day.
	 */
	special: string | null;
	/** The usual Sunday within a week after a special one, to open its order; null otherwise. */
	regular: string | null;
}

/**
 * The day the order of worship is for. Usually the next service day (`from`), but a special
 * service with no worship documents of its own (a Saturday concert) must not hide Sunday's
 * order for the whole week: when a usual service follows within seven days, that day is used.
 * A special service that has its own documents keeps the page, and so does one that is today
 * (the people running it want its team; the page moves on once it is over). A caller that has
 * already read which days have documents says so with `hasDocs`.
 */
export async function orderDay(
	db: D1Database,
	from: string,
	today = from,
	hasDocs: (day: string) => Promise<boolean> = async (day) =>
		(await docsForSunday(db, day)).some((d) => d.status === 'active')
): Promise<string> {
	const soon = await servicesInRange(db, from, addDays(from, 14));
	const first = soon[0]?.date;
	if (!first || first <= today) return from;
	if (!soon.filter((s) => s.date === first).every((s) => s.special)) return from;
	if (await hasDocs(first)) return from;
	const last = addDays(first, 7);
	return soon.find((s) => s.date > first && s.date <= last && !s.special)?.date ?? from;
}

/**
 * The usual service day after a special one (a Saturday concert) that comes first, for the
 * "Go to Sunday's team" button. Null unless every service on the first day is special and a
 * usual service follows within a week. Unlike `orderDay`, documents and today do not matter.
 */
export async function regularDayAfter(
	db: D1Database,
	from: string
): Promise<{ special: string; regular: string } | null> {
	const soon = await servicesInRange(db, from, addDays(from, 14));
	const first = soon[0]?.date;
	if (!first || !soon.filter((s) => s.date === first).every((s) => s.special)) return null;
	const last = addDays(first, 7);
	const regular = soon.find((s) => s.date > first && s.date <= last && !s.special)?.date;
	return regular ? { special: first, regular } : null;
}

/** A document's items as an order, with the cues of the service whose layout it has. */
const readOrder = (
	d: WorshipDoc,
	parsed: ParsedOrder,
	chart: ParsedBlocking | null,
	usual: UsualOrders
): WeekOrder => ({
	order: weekOrder(d.service, parsed, chart, usual[d.service], d.text),
	receivedAt: d.receivedAt,
	header: parsed.header,
	unplaced: parsed.unplaced ?? 0,
	byAi: parsed.readBy === 'ai',
	from: 'document'
});

export async function loadOrder(
	db: D1Database,
	rota: string,
	today: string,
	/** The team for that day, when the page has already loaded it. */
	team?: ThisSundayData
): Promise<OrderPageData> {
	const [t, usual, changed] = await Promise.all([
		team ?? orderDay(db, today).then((day) => loadThisSunday(db, rota, day)),
		getUsualOrders(db),
		recentOrderChanges(db, today)
	]);
	const teams: OrderPageData['teams'] = { Traditional: null, Contemporary: null };
	/** The row each of the first two services' team came from: the id a hub order is kept under. */
	const idOf: Partial<Record<ServiceName, string>> = {};
	// The ordinary row first: a special service's seats wear the same names.
	for (const row of [...t.rows].sort((a, b) => Number(a.special) - Number(b.special))) {
		for (const g of row.groups) {
			// An order of service is for the first two only.
			if (isFirstService(g.service) && !teams[g.service]) {
				teams[g.service] = g.members;
				idOf[g.service] = row.id;
			}
		}
	}
	const served = inTimeOrder(['Traditional', 'Contemporary'] as const, t.date ?? undefined).filter(
		(s) => teams[s]?.some((m) => m.you)
	);
	const mine = [
		...new Set(served.flatMap((s) => teams[s]!.filter((m) => m.you).map((m) => m.tone)))
	];
	const week: OrderPageData['week'] = {};
	let blocking: OrderPageData['blocking'] = null;
	const unread: ServiceName[] = [];
	const hub: OrderPageData['hub'] = {};
	let shared: Awaited<ReturnType<typeof sharedOrdersFor>> = [];
	const docs: OrderPageData['docs'] = { Traditional: [], Contemporary: [] };
	const specials: OrderPageData['specials'] = {};
	if (t.date) {
		const [all, plans, got, rows] = await Promise.all([
			docsForSunday(db, t.date),
			pcoPlansFor(db, t.date),
			sharedOrdersFor(
				db,
				t.rows.map((r) => r.id)
			),
			servicesInRange(db, t.date, t.date)
		]);
		shared = got.filter(
			(o) =>
				t.rows.find((r) => r.id === o.serviceId)?.special ||
				!offOn(serviceKeyOf(o.service), t.date!)
		);
		const targets = targetsOf(rows);
		// A file given to a special or added service is that one's alone.
		const w = weekDocs(all.filter((d) => !d.target));
		for (const s of ['Traditional', 'Contemporary'] as const) docs[s] = pageDocs(w, s);
		const chart = w.blocking?.parsed?.type === 'blocking' ? w.blocking.parsed : null;
		if (chart && w.blocking)
			blocking = { chart, receivedAt: w.blocking.receivedAt, id: w.blocking.id };
		for (const s of inTimeOrder(['Traditional', 'Contemporary'] as const, t.date)) {
			// A service deleted from this date has no order here, wherever one might come from.
			if (offOn(serviceKeyOf(s), t.date)) continue;
			// A shared hub order is first: shared hub order, then the plan, then the file, then the
			// usual order (docs/SERVICE-PAGE-PLAN.md section 4). A working copy never gets here.
			const hubOrder = shared.find((o) => o.service === s && o.serviceId === idOf[s]);
			if (hubOrder) {
				week[s] = {
					order: orderFromItems(s, orderJobs(s), hubOrder.items, hubOrder.setlistKeys),
					receivedAt: hubOrder.sharedAt,
					header: [],
					unplaced: 0,
					byAi: false,
					from: 'hub'
				};
				continue;
			}
			const plan = plans[s];
			const fromPlan = plan ? planToOrder(plan) : null;
			if (plan && fromPlan) {
				week[s] = {
					order: weekOrder(s, fromPlan, s === 'Traditional' ? chart : null, usual[s]),
					receivedAt: plan.planUpdatedAt,
					header: fromPlan.header,
					unplaced: 0,
					byAi: false,
					from: 'planning-center'
				};
				continue;
			}
			const d = w.order[s];
			if (d?.parsed?.type !== 'order') {
				if (w.files[s].some((f) => f.kind === 'order')) unread.push(s);
				continue;
			}
			week[s] = readOrder(d, d.parsed, s === 'Traditional' ? chart : null, usual);
		}
		for (const sp of targets.filter((x) => x.special)) {
			const d = docsOf(sp, all, targets);
			const mine = [...d.own, ...(d.sure ? d.loose : [])];
			// A plan has no name of its own here: it is this service's when nothing else is on the day.
			const alone = targets.length === 1 ? (week.Contemporary ?? week.Traditional) : undefined;
			const own = newestOrder(d.own) ?? (d.sure ? newestOrder(d.loose) : null);
			const sheet = weekDocs(mine).blocking?.parsed;
			specials[sp.serviceId] = {
				docs: pageDocsOf(mine),
				read:
					alone?.from === 'planning-center'
						? alone
						: own?.parsed?.type === 'order'
							? readOrder(
									own,
									own.parsed,
									own.service === 'Traditional' && sheet?.type === 'blocking' ? sheet : null,
									usual
								)
							: null
			};
		}
	}
	for (const o of shared) {
		if (isFirstService(o.service) && idOf[o.service] === o.serviceId) continue;
		(hub[o.serviceId] ??= {})[o.service] = {
			order: orderFromItems(o.service, orderJobs(o.service), o.items, o.setlistKeys),
			sharedAt: o.sharedAt
		};
	}
	const special =
		t.rows.length && t.rows.every((r) => r.special) ? specialName(t.rows[0].note) : null;
	const regular = special && t.date ? ((await regularDayAfter(db, t.date))?.regular ?? null) : null;
	return {
		date: t.date,
		teams,
		served,
		mine,
		usual,
		week,
		blocking,
		unread,
		hub,
		docs,
		specials,
		changed,
		special,
		regular
	};
}
