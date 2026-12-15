// Daily counts for /admin/report, kept in D1 (table daily_stats, migrations/0007). App-owned:
// a sync never touches it. COUNTS ONLY: no name, email or contact detail is ever stored here.
//
// computeStats reads the figures the coordinator pages already use (admin-data.ts) and
// recordDailyStats stores today's row. maybeRecordDailyStats is what the 5-minute pull calls,
// and skips the write when today's row is under an hour old.
import { NOT_NEEDED } from '#lib/rota-types.js';
import { serviceSlots, slotTeam } from '#lib/slots.js';
import { aheadShareFor } from './rota-health.js';
import {
	ADMIN_WEEKS,
	jobStats,
	onRota,
	recentSignIns,
	trainedPeople,
	trainStats,
	weekStats
} from './admin-data.js';
import { confirmationsFor, dayConfirmation, TEAM_PART } from './confirmations.js';
import { arrivalBoard } from './arrivals.js';
import { addDays, listPeople, listTraining, servicesInRange, todayIso } from './db.js';

/** Bump when the shape of `data` changes; readers ignore rows with a version they do not know. */
export const STATS_VERSION = 1;
/** Skip the write when today's row is newer than this. */
export const MIN_WRITE_GAP_MS = 60 * 60 * 1000;

export type JobTone = 'sound' | 'pp' | 'stream' | 'cam';
export type PerJob = Record<JobTone, number>;

export interface Coverage {
	needed: number;
	filled: number;
	open: number;
	/** Whole percent filled, or null when no job is needed. */
	rate: number | null;
}

export interface DailyStats {
	v: typeof STATS_VERSION;
	/** yyyy-MM-dd, church time zone. */
	day: string;
	/** The next 8 weeks of service days. */
	weeks8: Coverage;
	/** The next service day (all its rows); date is null when the rota copy has none. */
	nextDay: Coverage & { date: string | null };
	people: { onRota: number; trainedAny: number; trained: PerJob; learning: PerJob };
	signIns: { ever: number; last30: number };
	/** For the next service day: who has said yes, not yet, or can't; and yeses made today. */
	confirmations: {
		date: string | null;
		confirmed: number;
		notYet: number;
		cant: number;
		madeToday: { app: number; link: number };
	};
	enquiries: { waiting: number; last30: number; total: number };
	/** The mirror keeps only the newest 50 Swap Log rows, so this cannot pass 50. */
	swaps: { last30: number };
	/** The most recent past service day: people holding a job, and how many ticked a step. */
	checklist: { date: string | null; withJob: number; ticked: number };
	/**
	 * Average share of the next 52 weeks of service days (Rota health). Optional so rows
	 * stored before it existed still load; never a name.
	 */
	load?: { aheadShare: number | null };
	/**
	 * "I'm here" (ARRIVALS = on only): on a service day, how many people holding a job checked in
	 * at the booth and how many were expected. Two counts, never a name.
	 */
	arrivals?: { date: string; checkedIn: number; expected: number };
}

function coverage(needed: number, filled: number): Coverage {
	return {
		needed,
		filled,
		open: needed - filled,
		rate: needed > 0 ? Math.round((filled / needed) * 100) : null
	};
}

const perJob = (rows: { tone: JobTone; v: number }[]): PerJob => {
	const out: PerJob = { sound: 0, pp: 0, stream: 0, cam: 0 };
	for (const r of rows) out[r.tone] = r.v;
	return out;
};

export async function computeStats(
	db: D1Database,
	today: string,
	opts: { arrivals?: boolean } = {}
): Promise<DailyStats> {
	const cutoffTs = `${addDays(today, -30)}T00:00:00.000Z`;
	const cutoffMs = Date.parse(cutoffTs);
	const [services, people, training, signIns] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)),
		listPeople(db),
		listTraining(db),
		recentSignIns(db, 5000)
	]);

	const jobs = jobStats(services);
	const needed = jobs.reduce((n, j) => n + j.needed, 0);
	const filled = jobs.reduce((n, j) => n + j.filled, 0);
	const nextDate = services[0]?.date ?? null;
	const dayRows = services.filter((s) => s.date === nextDate);
	const next = weekStats(dayRows)[0] ?? { needed: 0, filled: 0 };

	const confs = await confirmationsFor(
		db,
		dayRows.map((s) => s.id)
	);
	// The Swap Log rows themselves (not swapEntries, which folds Change Log rows in as well).
	const swapRows = (
		await db.prepare(`SELECT data FROM logs WHERE kind = 'swaps'`).all<{ data: string }>()
	).results.flatMap((r) => {
		try {
			return [JSON.parse(r.data) as { submitted?: unknown }];
		} catch {
			return [];
		}
	});
	const dc = dayConfirmation(dayRows, confs, swapRows as never);
	const swapsLast30 = swapRows.filter((r) => {
		const t = Date.parse(String(r.submitted ?? ''));
		return Number.isFinite(t) && t >= cutoffMs;
	}).length;

	const [enq, madeToday, checklist, ahead] = await Promise.all([
		db
			.prepare(
				`SELECT COUNT(*) AS total,
				        SUM(CASE WHEN status = 'new' THEN 1 ELSE 0 END) AS waiting,
				        SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS last30
				 FROM enquiries`
			)
			.bind(cutoffTs)
			.first<{ total: number; waiting: number | null; last30: number | null }>(),
		confirmedToday(db, today),
		checklistUse(db, today),
		aheadShareFor(db, today)
	]);

	// The AV four only: the stored daily series keeps its meaning (Creative counts live on the
	// Creative desk's health, docs/CREATIVE-SPLIT-PLAN.md step 8).
	const train = trainStats(training);
	const arr = opts.arrivals ? await arrivalBoard(db, today).catch(() => null) : null;
	return {
		v: STATS_VERSION,
		day: today,
		weeks8: coverage(needed, filled),
		nextDay: { date: nextDate, ...coverage(next.needed, next.filled) },
		people: {
			onRota: onRota(people).length,
			trainedAny: trainedPeople(training),
			trained: perJob(train.map((t) => ({ tone: t.tone as JobTone, v: t.trained }))),
			learning: perJob(train.map((t) => ({ tone: t.tone as JobTone, v: t.learning })))
		},
		signIns: { ever: signIns.length, last30: signIns.filter((s) => s.lastSeen >= cutoffTs).length },
		confirmations: {
			date: nextDate,
			confirmed: dc.confirmed.length,
			notYet: dc.notYet.length,
			cant: dc.cant.length,
			madeToday
		},
		enquiries: { waiting: enq?.waiting ?? 0, last30: enq?.last30 ?? 0, total: enq?.total ?? 0 },
		swaps: { last30: swapsLast30 },
		checklist,
		load: { aheadShare: ahead },
		...(arr && arr.expected > 0
			? { arrivals: { date: arr.date, checkedIn: arr.checkedIn, expected: arr.expected } }
			: {})
	};
}

/** Confirmations stored today (church time zone), by how they were made. */
async function confirmedToday(
	db: D1Database,
	today: string
): Promise<{ app: number; link: number }> {
	const { results } = await db
		.prepare(
			`SELECT via, at FROM confirmations WHERE at >= ? AND service_id NOT LIKE '%${TEAM_PART}'`
		)
		.bind(`${addDays(today, -1)}T00:00:00.000Z`)
		.all<{ via: string; at: string }>();
	const out = { app: 0, link: 0 };
	for (const r of results) {
		if (todayIso(new Date(r.at)) !== today) continue;
		if (r.via === 'link') out.link++;
		else out.app++;
	}
	return out;
}

/** For the latest service day before today: people holding a job, and how many ticked a step. */
async function checklistUse(db: D1Database, today: string): Promise<DailyStats['checklist']> {
	const past = await servicesInRange(db, addDays(today, -60), addDays(today, -1));
	const date = past.at(-1)?.date ?? null;
	if (!date) return { date: null, withJob: 0, ticked: 0 };
	const rows = past.filter((s) => s.date === date);
	const holders = new Set<string>();
	for (const s of rows) {
		// Checklist jobs only: Photo and Video have no setup checklist.
		for (const k of serviceSlots(s.slots).filter((x) => slotTeam(x) === 'av')) {
			const v = s.slots[k];
			if (v && v !== NOT_NEEDED) holders.add(v);
		}
	}
	const { results } = await db
		.prepare(
			`SELECT DISTINCT person FROM checklist_ticks
			 WHERE ticked = 1 AND service_id IN (SELECT value FROM json_each(?))`
		)
		.bind(JSON.stringify(rows.map((s) => s.id)))
		.all<{ person: string }>();
	return {
		date,
		withJob: holders.size,
		ticked: results.filter((r) => holders.has(r.person)).length
	};
}

/** Store today's row; the same day is replaced, so the last run of the day wins. */
export async function recordDailyStats(
	db: D1Database,
	today: string,
	now = new Date(),
	opts: { arrivals?: boolean } = {}
): Promise<DailyStats> {
	const stats = await computeStats(db, today, opts);
	await db
		.prepare(
			`INSERT INTO daily_stats (day, data, at) VALUES (?, ?, ?)
			 ON CONFLICT(day) DO UPDATE SET data = excluded.data, at = excluded.at`
		)
		.bind(today, JSON.stringify(stats), now.toISOString())
		.run();
	return stats;
}

/**
 * What the 5-minute pull calls: record today's row unless it was written less than an hour
 * ago. Never throws, so a failure cannot break the sync.
 */
export async function maybeRecordDailyStats(
	db: D1Database,
	now = new Date(),
	opts: { arrivals?: boolean } = {}
): Promise<'written' | 'fresh' | 'failed'> {
	try {
		const today = todayIso(now);
		const row = await db
			.prepare(`SELECT at FROM daily_stats WHERE day = ?`)
			.bind(today)
			.first<{ at: string }>();
		const last = row ? Date.parse(row.at) : NaN;
		if (Number.isFinite(last) && now.getTime() - last < MIN_WRITE_GAP_MS) return 'fresh';
		await recordDailyStats(db, today, now, opts);
		return 'written';
	} catch (e) {
		console.error('daily stats failed', e);
		return 'failed';
	}
}

/** Stored rows from `from` on, oldest first, with rows of an unknown version left out. */
export async function listDailyStats(db: D1Database, from: string): Promise<DailyStats[]> {
	const { results } = await db
		.prepare(`SELECT data FROM daily_stats WHERE day >= ? ORDER BY day`)
		.bind(from)
		.all<{ data: string }>();
	return results.flatMap((r) => {
		try {
			const d = JSON.parse(r.data) as DailyStats;
			return d.v === STATS_VERSION ? [d] : [];
		} catch {
			return [];
		}
	});
}
