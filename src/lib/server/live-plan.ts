// Today's service as it is about to be called: its rota row, its time and the planned order
// (this week's order of worship when it was read, else the published usual one).
import type { ServiceOrder } from '#lib/content/order.js';
import type { ServiceName } from '#lib/team.js';
import { todayIso } from './db.js';
import { serviceOfGroup } from '#lib/live-run.js';
import { loadOrder } from './team-order.js';
import { loadThisSunday, type TeamMember } from './team-sundays.js';

export interface PlannedService {
	date: string;
	service: ServiceName;
	serviceId: string;
	time: string | null;
	order: ServiceOrder;
	members: TeamMember[];
}

/** The service on today's rota, or null: nothing today, or not that service. */
export async function plannedService(
	db: D1Database,
	rota: string,
	service: ServiceName,
	now = new Date()
): Promise<PlannedService | null> {
	const today = todayIso(now);
	const team = await loadThisSunday(db, rota, today);
	if (team.date !== today) return null;
	for (const row of team.rows) {
		const group = row.groups.find((g) => serviceOfGroup(g.kind) === service);
		if (!group) continue;
		// Copied into the run when it starts (live_runs.order_json): editing the usual order later
		// never changes a run already going, only the next one.
		const o = await loadOrder(db, rota, today, team);
		const order = o.week[service]?.order ?? o.usual[service];
		return {
			date: today,
			service,
			serviceId: row.id,
			time: group.time,
			order,
			members: group.members
		};
	}
	return null;
}
