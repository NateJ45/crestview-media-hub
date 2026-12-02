// The usual order page (/my/this-sunday/order): the usual order per service (the published
// `order` document, else the code order: getUsualOrders in order-docs.ts), beside who is on each job this Sunday (from the rota mirror). When the
// planner's order of worship for that Sunday has come in (worship-docs.ts), its items replace
// the template for that service, with the template's cues matched per item (#lib/worship.ts).
import type { JobTone, ServiceName } from '#lib/team.js';
import { loadThisSunday, type ThisSundayData, type TeamMember } from './team-sundays.js';
import { docsForSunday, pageDocs, weekDocs, type PageDoc } from './worship-docs.js';
import { weekOrder, type ParsedBlocking, type ParsedOrder } from '#lib/worship.js';
import type { ServiceOrder } from '#lib/content/order.js';
import type { UsualOrders } from '#lib/order-doc.js';
import { getUsualOrders } from './order-docs.js';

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
	week: Partial<
		Record<
			ServiceName,
			{
				order: ServiceOrder;
				receivedAt: string;
				header: string[];
				/** Lines of the document the item reader left out (they are in its full words). */
				unplaced: number;
			}
		>
	>;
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
}

export async function loadOrder(
	db: D1Database,
	rota: string,
	today: string,
	/** The team for that day, when the page has already loaded it. */
	team?: ThisSundayData
): Promise<OrderPageData> {
	const [t, usual] = await Promise.all([
		team ?? loadThisSunday(db, rota, today),
		getUsualOrders(db)
	]);
	const teams: OrderPageData['teams'] = { Traditional: null, Contemporary: null };
	for (const row of t.rows) {
		for (const g of row.groups) {
			const service: ServiceName = g.kind === 'svcC' ? 'Contemporary' : 'Traditional';
			if (!teams[service]) teams[service] = g.members;
		}
	}
	const served = (['Traditional', 'Contemporary'] as const).filter((s) =>
		teams[s]?.some((m) => m.you)
	);
	const mine = [
		...new Set(served.flatMap((s) => teams[s]!.filter((m) => m.you).map((m) => m.tone)))
	];
	const week: OrderPageData['week'] = {};
	let blocking: OrderPageData['blocking'] = null;
	const unread: ServiceName[] = [];
	const docs: OrderPageData['docs'] = { Traditional: [], Contemporary: [] };
	if (t.date) {
		const w = weekDocs(await docsForSunday(db, t.date));
		for (const s of ['Traditional', 'Contemporary'] as const) docs[s] = pageDocs(w, s);
		const chart = w.blocking?.parsed?.type === 'blocking' ? w.blocking.parsed : null;
		if (chart && w.blocking)
			blocking = { chart, receivedAt: w.blocking.receivedAt, id: w.blocking.id };
		for (const s of ['Traditional', 'Contemporary'] as const) {
			const d = w.order[s];
			if (d?.parsed?.type !== 'order') {
				if (w.files[s].some((f) => f.kind === 'order')) unread.push(s);
				continue;
			}
			const parsed: ParsedOrder = d.parsed;
			week[s] = {
				order: weekOrder(s, parsed, s === 'Traditional' ? chart : null, usual[s]),
				receivedAt: d.receivedAt,
				header: parsed.header,
				unplaced: parsed.unplaced ?? 0
			};
		}
	}
	return { date: t.date, teams, served, mine, usual, week, blocking, unread, docs };
}
