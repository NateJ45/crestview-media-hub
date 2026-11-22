// The usual order page (/my/this-sunday/order): the fixed template per service from
// content/order.ts, beside who is on each job this Sunday (from the rota mirror).
import type { JobTone, ServiceName } from '#lib/team.js';
import { loadThisSunday, type TeamMember } from './team-sundays.js';

export interface OrderPageData {
	/** The next service day, or null when the rota has nothing coming. */
	date: string | null;
	/** This Sunday's team for each service; null when that service has no row that day. */
	teams: Record<ServiceName, TeamMember[] | null>;
	/** Services you serve that day, Traditional first when both. */
	served: ServiceName[];
	/** Your jobs that day. */
	mine: JobTone[];
}

export async function loadOrder(
	db: D1Database,
	rota: string,
	today: string
): Promise<OrderPageData> {
	const t = await loadThisSunday(db, rota, today);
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
	return { date: t.date, teams, served, mine };
}
