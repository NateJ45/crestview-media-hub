// How quick the hub feels on real devices (docs/REFERENCE.md "Insights", docs/PERFORMANCE.md
// "Measured on real devices"). Shared by the reporter in the browser (#lib/vitals.ts), the
// endpoint that counts what it sends (#lib/server/speed.ts) and the leaders' Speed page. Times are
// kept as counts in fixed buckets, so a day's numbers are sums and nothing about one visit stays.

/** What is timed. `tap`: a press on a link to the new page drawn. `inp`: the slowest press on a
 *  page to its next frame (Interaction to Next Paint). `load`: opening the hub to the first page drawn. */
export const SPEED_METRICS = ['tap', 'inp', 'load'] as const;
export type SpeedMetric = (typeof SPEED_METRICS)[number];

export const SPEED_DEVICES = ['phone', 'desktop'] as const;
export type SpeedDevice = (typeof SPEED_DEVICES)[number];

/** The connection when the browser says (Chrome and Android do; Safari never). */
export const SPEED_NETS = ['4g', '3g', '2g', 'unknown'] as const;
export type SpeedNet = (typeof SPEED_NETS)[number];

/** The top of each bucket in milliseconds; a time over the last one is not kept. */
export const SPEED_BUCKETS = [
	25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 650, 800, 1000, 1300, 1600, 2000, 2500, 3000, 4000,
	5000, 6500, 8000, 10000, 15000, 30000
] as const;
export const SPEED_MAX_MS = SPEED_BUCKETS[SPEED_BUCKETS.length - 1];

/** Samples in one send. The reporter sends sooner when it has this many. */
export const SPEED_MAX_BATCH = 40;

/** One timing as the reporter sends it: route id, measure, milliseconds. */
export type SpeedSample = { r: string; m: SpeedMetric; v: number };
/** One send: the device class, the connection and the timings. */
export type SpeedBatch = { d: SpeedDevice; c: SpeedNet; s: SpeedSample[] };

export const isMetric = (m: unknown): m is SpeedMetric =>
	typeof m === 'string' && (SPEED_METRICS as readonly string[]).includes(m);
export const isDevice = (d: unknown): d is SpeedDevice =>
	typeof d === 'string' && (SPEED_DEVICES as readonly string[]).includes(d);
export const isNet = (c: unknown): c is SpeedNet =>
	typeof c === 'string' && (SPEED_NETS as readonly string[]).includes(c);

/**
 * A route id worth timing: a SvelteKit pattern ("/(team)/my/sunday/[id]"), never an address, and
 * never a public page (nothing is measured there).
 */
export function isTimedRoute(r: unknown): r is string {
	return (
		typeof r === 'string' &&
		/^\/[A-Za-z0-9_\-/[\]().=]{0,120}$/.test(r) &&
		!r.startsWith('/(public)')
	);
}

/** The bucket a time falls in, or -1 when it is not a time we keep. */
export function bucketOf(ms: number): number {
	if (!Number.isFinite(ms) || ms <= 0 || ms > SPEED_MAX_MS) return -1;
	return SPEED_BUCKETS.findIndex((top) => ms <= top);
}

/**
 * The time under which `q` of the counts fall (0.5 = median), read from bucket counts by
 * spreading each bucket's count evenly between its bottom and top. Rounded to 10ms; null for none.
 */
export function percentile(counts: readonly number[], q: number): number | null {
	const total = counts.reduce((a, b) => a + b, 0);
	if (total <= 0) return null;
	const want = q * total;
	let seen = 0;
	for (let i = 0; i < counts.length; i++) {
		const n = counts[i] ?? 0;
		if (n > 0 && seen + n >= want) {
			const lo = i === 0 ? 0 : SPEED_BUCKETS[i - 1];
			const hi = SPEED_BUCKETS[i] ?? SPEED_MAX_MS;
			const at = lo + ((want - seen) / n) * (hi - lo);
			return Math.max(10, Math.round(at / 10) * 10);
		}
		seen += n;
	}
	return SPEED_MAX_MS;
}

/** Fewer timings than this and the page says "Too few to judge" instead of a verdict. */
export const SPEED_MIN_JUDGE = 5;

export type SpeedVerdict = 'quick' | 'fine' | 'slow' | 'few';

/** The p75 a measure must keep under to be "Quick", then "Fine"; over both is "Slow". */
export const SPEED_LIMITS: Record<SpeedMetric, [number, number]> = {
	tap: [400, 1000],
	inp: [200, 500],
	load: [2000, 4000]
};

/** Judged on the 75th percentile, the way Core Web Vitals are. */
export function verdictOf(metric: SpeedMetric, p75: number | null, n: number): SpeedVerdict {
	if (p75 === null || n < SPEED_MIN_JUDGE) return 'few';
	const [quick, fine] = SPEED_LIMITS[metric];
	return p75 <= quick ? 'quick' : p75 <= fine ? 'fine' : 'slow';
}

/** The word beside every colour; never red or green (those are for Live and Next). */
export const VERDICT_WORDS: Record<SpeedVerdict, string> = {
	quick: 'Quick',
	fine: 'Fine',
	slow: 'Slow',
	few: 'Too few to judge'
};
export const VERDICT_TONE = {
	quick: 'info',
	fine: 'neutral',
	slow: 'warn',
	few: 'neutral'
} as const satisfies Record<SpeedVerdict, string>;

export const METRIC_WORDS: Record<SpeedMetric, { title: string; unit: [string, string] }> = {
	tap: { title: 'Tap to page drawn', unit: ['tap', 'taps'] },
	inp: { title: 'Slowest press on a page', unit: ['page', 'pages'] },
	load: { title: 'Opening the hub', unit: ['open', 'opens'] }
};

/** "/(team)/my/sunday/[id]" reads "/my/sunday/[id]": the groups are folders, not addresses. */
export function routeLabel(route: string): string {
	return route.replace(/\/\([^)]+\)/g, '') || '/';
}

/** "240 ms" under a second, "1.3 s" from there. */
export function speedMs(ms: number | null): string {
	if (ms === null) return 'None yet';
	return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export type SpeedRow = {
	route: string;
	label: string;
	device: SpeedDevice;
	metric: SpeedMetric;
	n: number;
	p50: number | null;
	p75: number | null;
	p95: number | null;
	verdict: SpeedVerdict;
};
export type SpeedDay = {
	day: string;
	device: SpeedDevice;
	metric: SpeedMetric;
	n: number;
	p50: number | null;
};
export type SpeedNetShare = { device: SpeedDevice; net: SpeedNet; n: number };
export type SpeedReport = {
	from: string;
	to: string;
	total: number;
	/** Every page and measure on each device class over the whole stretch, most timed first. */
	rows: SpeedRow[];
	/** The same measure over all pages, per device and day, for the day-by-day chart. */
	days: SpeedDay[];
	/** How many timings came over each connection, per device. */
	nets: SpeedNetShare[];
	/** Every page on one device for one measure, summed over pages. */
	overall: SpeedRow[];
};
