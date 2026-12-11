// Speed timings from real devices (table speed_counts, migration 0208; docs/REFERENCE.md
// "Insights", docs/PERFORMANCE.md "Measured on real devices"). COUNTS ONLY: a send adds one to a
// day's bucket for its page pattern, device class, measure and connection. The sender is never
// stored; their daily allowance is a hash in self_limits, like the feature-use counters.
import {
	SPEED_BUCKETS,
	SPEED_MAX_BATCH,
	bucketOf,
	isDevice,
	isMetric,
	isNet,
	isTimedRoute,
	percentile,
	routeLabel,
	verdictOf,
	type SpeedBatch,
	type SpeedDevice,
	type SpeedMetric,
	type SpeedNet,
	type SpeedReport,
	type SpeedRow,
	type SpeedSample
} from '#lib/speed.js';

export type { SpeedReport, SpeedRow };
import { addDays } from './db.js';
import { takeSelfLimit } from './self-limits.js';

/** Days kept; the page shows the last SPEED_DAYS of them. */
export const SPEED_KEEP_DAYS = 60;
export const SPEED_DAYS = 14;

/**
 * What a send may carry, or null. A sample that is not a timed route, a known measure and a
 * time we keep is dropped; a send with none left is refused.
 */
export function parseSpeedBatch(body: unknown): SpeedBatch | null {
	if (!body || typeof body !== 'object') return null;
	const b = body as { d?: unknown; c?: unknown; s?: unknown };
	if (!isDevice(b.d) || !Array.isArray(b.s) || b.s.length > SPEED_MAX_BATCH) return null;
	const c: SpeedNet = isNet(b.c) ? b.c : 'unknown';
	const s: SpeedSample[] = [];
	for (const x of b.s as unknown[]) {
		const one = (x ?? {}) as { r?: unknown; m?: unknown; v?: unknown };
		if (!isTimedRoute(one.r) || !isMetric(one.m) || typeof one.v !== 'number') continue;
		if (bucketOf(one.v) < 0) continue;
		s.push({ r: one.r, m: one.m, v: one.v });
	}
	return s.length ? { d: b.d, c, s } : null;
}

/**
 * Count a send. False when the person has used today's allowance (SELF_LIMITS.vitals) and
 * nothing changes. One batch: drop old days, then one upsert per bucket the send touched.
 */
export async function recordSpeed(
	db: D1Database,
	batch: SpeedBatch,
	day: string,
	person: string
): Promise<boolean> {
	if (!(await takeSelfLimit(db, 'vitals', person, day))) return false;
	const counts = new Map<
		string,
		{ route: string; metric: SpeedMetric; bucket: number; n: number }
	>();
	for (const s of batch.s) {
		const bucket = bucketOf(s.v);
		const key = `${s.r}|${s.m}|${bucket}`;
		const had = counts.get(key);
		if (had) had.n++;
		else counts.set(key, { route: s.r, metric: s.m, bucket, n: 1 });
	}
	await db.batch([
		db.prepare(`DELETE FROM speed_counts WHERE day < ?`).bind(addDays(day, -SPEED_KEEP_DAYS)),
		...[...counts.values()].map((c) =>
			db
				.prepare(
					`INSERT INTO speed_counts (day, route, device, metric, net, bucket, n)
					 VALUES (?, ?, ?, ?, ?, ?, ?)
					 ON CONFLICT (day, route, device, metric, net, bucket) DO UPDATE SET n = n + excluded.n`
				)
				.bind(day, c.route, batch.d, c.metric, batch.c, c.bucket, c.n)
		)
	]);
	return true;
}

type Count = { route: string; device: string; metric: string; bucket: number; n: number };

function summarise(
	route: string,
	device: SpeedDevice,
	metric: SpeedMetric,
	counts: number[]
): SpeedRow {
	const n = counts.reduce((a, b) => a + b, 0);
	const p75 = percentile(counts, 0.75);
	return {
		route,
		label: route ? routeLabel(route) : 'Every page',
		device,
		metric,
		n,
		p50: percentile(counts, 0.5),
		p75,
		p95: percentile(counts, 0.95),
		verdict: verdictOf(metric, p75, n)
	};
}

const blank = () => SPEED_BUCKETS.map(() => 0);

/** The last SPEED_DAYS days up to `today`, read in three grouped queries. */
export async function speedReport(db: D1Database, today: string): Promise<SpeedReport> {
	const from = addDays(today, -(SPEED_DAYS - 1));
	const [byRoute, byDay, byNet] = await Promise.all([
		db
			.prepare(
				`SELECT route, device, metric, bucket, SUM(n) AS n FROM speed_counts
				 WHERE day >= ? GROUP BY route, device, metric, bucket`
			)
			.bind(from)
			.all<Count>(),
		db
			.prepare(
				`SELECT day, device, metric, bucket, SUM(n) AS n FROM speed_counts
				 WHERE day >= ? GROUP BY day, device, metric, bucket`
			)
			.bind(from)
			.all<Count & { day: string }>(),
		db
			.prepare(
				`SELECT device, net, SUM(n) AS n FROM speed_counts WHERE day >= ? GROUP BY device, net`
			)
			.bind(from)
			.all<{ device: string; net: string; n: number }>()
	]);

	const pages = new Map<
		string,
		{ route: string; device: SpeedDevice; metric: SpeedMetric; c: number[] }
	>();
	const all = new Map<string, { device: SpeedDevice; metric: SpeedMetric; c: number[] }>();
	let total = 0;
	for (const r of byRoute.results) {
		if (!isDevice(r.device) || !isMetric(r.metric) || !(r.bucket in SPEED_BUCKETS)) continue;
		const k = `${r.route}|${r.device}|${r.metric}`;
		const p = pages.get(k) ?? { route: r.route, device: r.device, metric: r.metric, c: blank() };
		p.c[r.bucket] += r.n;
		pages.set(k, p);
		const ak = `${r.device}|${r.metric}`;
		const a = all.get(ak) ?? { device: r.device, metric: r.metric, c: blank() };
		a.c[r.bucket] += r.n;
		all.set(ak, a);
		total += r.n;
	}

	const days = new Map<
		string,
		{ day: string; device: SpeedDevice; metric: SpeedMetric; c: number[] }
	>();
	for (const r of byDay.results) {
		if (!isDevice(r.device) || !isMetric(r.metric) || !(r.bucket in SPEED_BUCKETS)) continue;
		const k = `${r.day}|${r.device}|${r.metric}`;
		const d = days.get(k) ?? { day: r.day, device: r.device, metric: r.metric, c: blank() };
		d.c[r.bucket] += r.n;
		days.set(k, d);
	}

	return {
		from,
		to: today,
		total,
		rows: [...pages.values()]
			.map((p) => summarise(p.route, p.device, p.metric, p.c))
			.sort((a, b) => b.n - a.n || a.label.localeCompare(b.label)),
		overall: [...all.values()].map((a) => summarise('', a.device, a.metric, a.c)),
		days: [...days.values()]
			.map((d) => ({
				day: d.day,
				device: d.device,
				metric: d.metric,
				n: d.c.reduce((x, y) => x + y, 0),
				p50: percentile(d.c, 0.5)
			}))
			.sort((a, b) => a.day.localeCompare(b.day)),
		nets: byNet.results
			.filter((r) => isDevice(r.device) && isNet(r.net))
			.map((r) => ({ device: r.device as SpeedDevice, net: r.net as SpeedNet, n: r.n }))
	};
}
