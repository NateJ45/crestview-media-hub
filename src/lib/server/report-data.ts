// What /admin/report loads: today's live counts, the stored daily rows for up to a year, and
// enquiries and swaps per month (those two are real history in their own tables, so they need
// no back-filling). Counts only.
import { shiftDay } from '#lib/report.js';
import type { UsageDay } from '#lib/order-use.js';
import { computeStats, listDailyStats, type DailyStats } from './stats.js';
import { requestStats, type RequestStats } from './requests.js';
import { listUsage } from './usage.js';
import { listHelpful } from './wiki-helpful.js';
import type { GuideRef, HelpfulDay } from '#lib/wiki/helpful.js';

export interface MonthCount {
	/** yyyy-MM */
	month: string;
	enquiries: number;
	swaps: number;
}

export interface ReportData {
	today: string;
	/** Computed now, so the headline numbers are live even before today's row is stored. */
	current: DailyStats;
	/** Stored days, oldest first, with today's row replaced by `current`. */
	rows: DailyStats[];
	/** The last 12 months, oldest first (months before the hub existed are simply 0). */
	months: MonthCount[];
	/** Feature use counters (the usual order), oldest first. Counts only. */
	usage: UsageDay[];
	/** "Did this guide help?" answers per guide and day, oldest first. Counts only. */
	helpful: HelpfulDay[];
	/** The live guides, to name the ones in `helpful`. */
	guides: GuideRef[];
	/** "Can't make it" and in-app asks for cover, the last 90 days. Counts only. */
	cover: RequestStats;
}

/** yyyy-MM for the n months ending at today's month, oldest first. */
export function lastMonths(today: string, n: number): string[] {
	let y = Number(today.slice(0, 4));
	let m = Number(today.slice(5, 7));
	const out: string[] = [];
	for (let i = 0; i < n; i++) {
		out.unshift(`${y}-${String(m).padStart(2, '0')}`);
		if (--m === 0) {
			m = 12;
			y--;
		}
	}
	return out;
}

async function monthCounts(db: D1Database, today: string): Promise<MonthCount[]> {
	const months = lastMonths(today, 12);
	const from = `${months[0]}-01`;
	const enq = await db
		.prepare(
			`SELECT substr(created_at, 1, 7) AS m, COUNT(*) AS n FROM enquiries
			 WHERE created_at >= ? GROUP BY m`
		)
		.bind(from)
		.all<{ m: string; n: number }>();
	const swapRows = await db.prepare(`SELECT data FROM logs WHERE kind = 'swaps'`).all<{
		data: string;
	}>();
	const swaps = new Map<string, number>();
	for (const r of swapRows.results) {
		try {
			const t = (JSON.parse(r.data) as { submitted?: unknown }).submitted;
			const m = new Date(String(t ?? '')).toISOString().slice(0, 7);
			swaps.set(m, (swaps.get(m) ?? 0) + 1);
		} catch {
			// a row without a usable date is left out
		}
	}
	const enquiries = new Map(enq.results.map((r) => [r.m, r.n]));
	return months.map((month) => ({
		month,
		enquiries: enquiries.get(month) ?? 0,
		swaps: swaps.get(month) ?? 0
	}));
}

export async function reportData(db: D1Database, today: string): Promise<ReportData> {
	const [current, stored, months, usage, helpful, guides, cover] = await Promise.all([
		computeStats(db, today),
		listDailyStats(db, shiftDay(today, -366)),
		monthCounts(db, today),
		listUsage(db, shiftDay(today, -366)),
		listHelpful(db, shiftDay(today, -366)),
		db
			.prepare(`SELECT id, title, slug FROM wiki_pages WHERE archived_at IS NULL`)
			.all<GuideRef>()
			.then((r) => r.results),
		requestStats(db, `${shiftDay(today, -90)}T00:00:00.000Z`, new Date().toISOString())
	]);
	return {
		today,
		current,
		rows: [...stored.filter((r) => r.day !== today), current],
		months,
		usage,
		helpful,
		guides,
		cover
	};
}
