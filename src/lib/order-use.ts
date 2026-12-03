// The usual order's use, summed for /admin/report. Pure (the report's period switch runs it in
// the browser). Counts only: the stored rows never say who.
import { periodStart, shiftDay } from './report.js';

// walk.*: guided fixes ending "Fixed it" or "Grab a coordinator" (src/lib/guided-fix.ts).
export const USAGE_KEYS = [
	'order.view',
	'order.service',
	'order.job',
	'order.jump',
	'walk.fixed',
	'walk.grab'
] as const;
export type UsageKey = (typeof USAGE_KEYS)[number];

export interface UsageDay {
	/** yyyy-MM-dd, church time zone. */
	day: string;
	counts: Partial<Record<UsageKey, number>>;
}

export interface OrderUse {
	views: number;
	/** Service switches, cue switches and playlist jumps together. */
	interactions: number;
	/** Days with at least one view. */
	days: number;
	/** Seven-day buckets ending today, oldest first. */
	weekly: { from: string; views: number; interactions: number }[];
}

const viewsOf = (c: UsageDay['counts']) => c['order.view'] ?? 0;
const interactionsOf = (c: UsageDay['counts']) =>
	(c['order.service'] ?? 0) + (c['order.job'] ?? 0) + (c['order.jump'] ?? 0);

/** Use across the report period ending today (same start as the other figures), plus weeks. */
export function orderUse(rows: UsageDay[], today: string, periodDays: number, weeks = 8): OrderUse {
	const start = periodStart(today, periodDays);
	const inP = rows.filter((r) => r.day > start && r.day <= today);
	const sum = (list: UsageDay[], f: (c: UsageDay['counts']) => number) =>
		list.reduce((n, r) => n + f(r.counts), 0);
	const weekly = Array.from({ length: weeks }, (_, i) => {
		const from = shiftDay(today, -7 * (weeks - i) + 1);
		const to = shiftDay(from, 6);
		const w = rows.filter((r) => r.day >= from && r.day <= to);
		return { from, views: sum(w, viewsOf), interactions: sum(w, interactionsOf) };
	});
	return {
		views: sum(inP, viewsOf),
		interactions: sum(inP, interactionsOf),
		days: inP.filter((r) => viewsOf(r.counts) > 0).length,
		weekly
	};
}
