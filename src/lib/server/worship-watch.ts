// Early warning about the coming day's order of worship: the D1 side (rules in
// #lib/worship-watch.ts, docs/REFERENCE.md "Worship documents"). Worked out when a coordinator's page
// loads (the overview, the rail's count, the bell, /admin/worship), from the rota mirror and
// worship_docs. It writes nothing, sends nothing, and never throws: a problem reading it means
// no warning, never a broken page. Callers check `worship.manage` first.
import { offOn, serviceKeyOf } from '#lib/catalog.js';
import { servicesOn } from '#lib/service-day.js';
import type { ServiceName } from '#lib/team.js';
import { orderAlerts, type OrderAlert, type WatchDoc } from '#lib/worship-watch.js';
import { addDays, audit, getMeta, servicesInRange, todayIso } from './db.js';
import { orderDay } from './team-order.js';
import { currentTeamDay } from './team-sundays.js';
import { pcoPlansFor } from './planning-center.js';
import { planToOrder } from '#lib/planning-center.js';
import { sharedOrdersBetween } from './service-orders.js';

type Row = {
	id: string;
	sunday: string;
	kind: string;
	target: string;
	service: ServiceName;
	received_at: string;
	parsed: string | null;
	checked_at: string | null;
};

function watchDoc(r: Row): WatchDoc {
	let items: number | null = null;
	let unplaced = 0;
	let byAi = false;
	try {
		const p = r.parsed ? (JSON.parse(r.parsed) as Record<string, unknown>) : null;
		if (p?.type === 'order' && Array.isArray(p.items)) {
			items = p.items.length;
			unplaced = typeof p.unplaced === 'number' ? p.unplaced : 0;
			byAi = p.readBy === 'ai';
		}
	} catch {
		items = null;
	}
	return {
		id: r.id,
		service: r.service,
		receivedAt: r.received_at,
		items,
		unplaced,
		byAi,
		checked: !!r.checked_at
	};
}

/**
 * What coordinators should know about the coming service day's order, or [] when all is well,
 * nothing is coming within a week, or anything at all goes wrong. The day is the one the order
 * page shows (a special service with no documents does not shadow Sunday).
 */
export async function loadOrderAlerts(db: D1Database, now = new Date()): Promise<OrderAlert[]> {
	try {
		const today = todayIso(now);
		const from = await currentTeamDay(db, today, now);
		// One read for every day this may be about: a special service next used to cost a second one.
		const docsP = db
			.prepare(
				`SELECT id, sunday, kind, target, service, received_at, parsed, checked_at FROM worship_docs
				 WHERE sunday >= ? AND sunday <= ? AND status = 'active'`
			)
			.bind(from, addDays(from, 14))
			.all<Row>()
			.then((r) => r.results);
		const start = await orderDay(db, from, today, async (d) =>
			(await docsP).some((x) => x.sunday === d)
		);
		const [meta, soon] = await Promise.all([
			getMeta(db),
			servicesInRange(db, start, addDays(start, 7))
		]);
		const day = soon[0]?.date.slice(0, 10) ?? null;
		if (!day) return [];
		const services = servicesOn(soon, meta?.setup, day).map((s) => s.name as ServiceName);
		const [docs, last, plans, shared] = await Promise.all([
			docsP.then((l) => l.filter((d) => d.sunday === day && d.kind === 'order' && !d.target)),
			db
				.prepare(
					`SELECT MAX(imported_at) AS at FROM worship_docs WHERE message_id NOT LIKE 'upload-%'`
				)
				.first<{ at: string | null }>(),
			pcoPlansFor(db, day),
			sharedOrdersBetween(db, day, day)
		]);
		// A service with a Planning Center plan (switched on) takes its order from the plan, so
		// nothing about its documents needs a leader.
		const planned = new Set(
			(Object.keys(plans) as ServiceName[]).filter((s) => {
				const p = plans[s];
				return p && planToOrder(p);
			})
		);
		// An order a leader shared in the hub counts as arrived: nothing about its file needs a leader.
		for (const o of shared) planned.add(o.service);
		// Nor does a service leaders deleted from that date.
		for (const s of ['Traditional', 'Contemporary'] as const)
			if (offOn(serviceKeyOf(s), day)) planned.add(s);
		return orderAlerts({
			now,
			day,
			services,
			docs: docs.map(watchDoc),
			lastImport: last?.at ?? null
		}).filter((a) => !planned.has(a.service));
	} catch {
		return [];
	}
}

/**
 * "Looks right": a coordinator has looked at how this file read, so its warning rests until
 * the file is read again, moved or replaced. Audited; nothing else changes.
 */
export async function markWorshipChecked(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(`UPDATE worship_docs SET checked_at = ?, checked_by = ? WHERE id = ?`)
		.bind(now.toISOString(), by, id)
		.run();
	const ok = (r.meta.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'worship-checked', { id });
	return ok;
}
