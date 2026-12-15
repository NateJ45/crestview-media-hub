// Speed timings over the real migrations (node:sqlite): what a send may carry, day counts with
// nobody stored, the daily allowance, the percentiles the Speed page shows, and the /vitals
// endpoint's refusals. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { SPEED_MAX_BATCH, percentile, bucketOf, verdictOf, routeLabel } from '#lib/speed.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { SELF_LIMITS } from './self-limits';
import { parseSpeedBatch, recordSpeed, speedReport } from './speed';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/vitals/+server.js');

const DAY = '2026-12-11';
const SUNDAY = '/(team)/my/schedule/next';
let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
	env.DB = db;
});

const batch = (s: { r: string; m: string; v: unknown }[], d = 'phone', c: unknown = '4g') => ({
	d,
	c,
	s
});

describe('what a send may carry', () => {
	it('keeps known routes, measures and times, and drops the rest', () => {
		const b = parseSpeedBatch(
			batch([
				{ r: SUNDAY, m: 'tap', v: 320 },
				{ r: '/(public)/av', m: 'tap', v: 100 },
				{ r: 'https://hub.example/my?x=1', m: 'tap', v: 100 },
				{ r: SUNDAY, m: 'scroll', v: 100 },
				{ r: SUNDAY, m: 'inp', v: -4 },
				{ r: SUNDAY, m: 'inp', v: 999_999 },
				{ r: SUNDAY, m: 'load', v: '200' }
			])
		);
		expect(b?.s).toEqual([{ r: SUNDAY, m: 'tap', v: 320 }]);
		expect(b?.c).toBe('4g');
	});

	it('refuses a send with no device, too many timings or none left', () => {
		expect(parseSpeedBatch(null)).toBeNull();
		expect(parseSpeedBatch(batch([{ r: SUNDAY, m: 'tap', v: 300 }], 'tablet'))).toBeNull();
		expect(parseSpeedBatch(batch([{ r: '/(public)', m: 'tap', v: 300 }]))).toBeNull();
		const many = Array.from({ length: SPEED_MAX_BATCH + 1 }, () => ({
			r: SUNDAY,
			m: 'tap',
			v: 300
		}));
		expect(parseSpeedBatch(batch(many))).toBeNull();
	});

	it('files an unknown connection as not said', () => {
		expect(parseSpeedBatch(batch([{ r: SUNDAY, m: 'tap', v: 300 }], 'phone', 'wifi'))?.c).toBe(
			'unknown'
		);
	});
});

describe('day counts', () => {
	it('adds sends into buckets and never stores who sent them', async () => {
		const b = parseSpeedBatch(
			batch([
				{ r: SUNDAY, m: 'tap', v: 310 },
				{ r: SUNDAY, m: 'tap', v: 320 },
				{ r: SUNDAY, m: 'inp', v: 80 }
			])
		)!;
		expect(await recordSpeed(db, b, DAY, 'Pat')).toBe(true);
		expect(await recordSpeed(db, b, DAY, 'Sam')).toBe(true);
		const rows = db.raw.prepare(`SELECT * FROM speed_counts ORDER BY metric`).all() as {
			metric: string;
			n: number;
			bucket: number;
		}[];
		expect(rows.map((r) => [r.metric, r.bucket, r.n])).toEqual([
			['inp', bucketOf(80), 2],
			['tap', bucketOf(310), 4]
		]);
		const everything = JSON.stringify(db.raw.prepare(`SELECT * FROM speed_counts`).all());
		expect(everything).not.toContain('Pat');
		expect(everything).not.toContain('Sam');
	});

	it('stops at the daily allowance and changes nothing past it', async () => {
		const b = parseSpeedBatch(batch([{ r: SUNDAY, m: 'tap', v: 300 }]))!;
		for (let i = 0; i < SELF_LIMITS.vitals; i++) await recordSpeed(db, b, DAY, 'Pat');
		expect(await recordSpeed(db, b, DAY, 'Pat')).toBe(false);
		const { n } = db.raw.prepare(`SELECT SUM(n) AS n FROM speed_counts`).get() as { n: number };
		expect(n).toBe(SELF_LIMITS.vitals);
	});

	it('drops days past the keep window on the next write', async () => {
		const b = parseSpeedBatch(batch([{ r: SUNDAY, m: 'tap', v: 300 }]))!;
		await recordSpeed(db, b, '2026-09-01', 'Pat');
		await recordSpeed(db, b, DAY, 'Pat');
		const days = db.raw.prepare(`SELECT DISTINCT day FROM speed_counts`).all() as { day: string }[];
		expect(days.map((d) => d.day)).toEqual([DAY]);
	});
});

describe('percentiles and the report', () => {
	it('reads percentiles from bucket counts', () => {
		const counts = Array(25).fill(0);
		counts[bucketOf(100)] = 10; // 75..100
		expect(percentile(counts, 0.5)).toBe(90);
		expect(percentile([], 0.5)).toBeNull();
		expect(verdictOf('tap', 300, 10)).toBe('quick');
		expect(verdictOf('tap', 900, 10)).toBe('fine');
		expect(verdictOf('tap', 1400, 10)).toBe('slow');
		expect(verdictOf('tap', 1400, 2)).toBe('few');
		expect(routeLabel('/(team)/my/sunday/[id]')).toBe('/my/sunday/[id]');
	});

	it('shows the last 14 days per page and device, phones and computers apart', async () => {
		const ph = parseSpeedBatch(
			batch(Array.from({ length: 10 }, (_, i) => ({ r: SUNDAY, m: 'tap', v: 200 + i * 10 })))
		)!;
		const pc = parseSpeedBatch(batch([{ r: SUNDAY, m: 'tap', v: 60 }], 'desktop', null))!;
		await recordSpeed(db, ph, DAY, 'Pat');
		await recordSpeed(db, pc, DAY, 'Pat');
		await recordSpeed(db, ph, '2026-11-01', 'Sam'); // before the 14 days
		const r = await speedReport(db, DAY);
		expect(r.total).toBe(11);
		const phone = r.rows.find((x) => x.device === 'phone')!;
		expect(phone).toMatchObject({
			label: '/my/schedule/next',
			metric: 'tap',
			n: 10,
			verdict: 'quick'
		});
		expect(phone.p50).toBeGreaterThanOrEqual(200);
		expect(phone.p95).toBeLessThanOrEqual(300);
		expect(r.rows.find((x) => x.device === 'desktop')?.verdict).toBe('few');
		expect(r.days).toHaveLength(2);
		expect(r.nets).toEqual(
			expect.arrayContaining([
				{ device: 'phone', net: '4g', n: 10 },
				{ device: 'desktop', net: 'unknown', n: 1 }
			])
		);
	});
});

describe('the /vitals endpoint', () => {
	const post = (body: string, opts: { user?: boolean; type?: string } = {}) =>
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		(route.POST as any)({
			locals: {
				user: opts.user === false ? null : { id: 'u1', email: 'pat@example.com', name: 'Pat' },
				rota: 'Pat',
				role: 'volunteer',
				roles: ['volunteer']
			},
			request: new Request('https://hub.example/vitals', {
				method: 'POST',
				headers: { 'content-type': opts.type ?? 'application/json' },
				body
			})
		}) as Promise<Response>;
	const good = JSON.stringify(batch([{ r: SUNDAY, m: 'tap', v: 300 }]));
	const stored = () =>
		(db.raw.prepare(`SELECT COUNT(*) AS n FROM speed_counts`).get() as { n: number }).n;

	it('counts a signed-in send', async () => {
		expect((await post(good)).status).toBe(204);
		expect(stored()).toBe(1);
	});

	it('refuses before writing anything: signed out, not JSON, broken or empty', async () => {
		expect((await post(good, { user: false })).status).toBe(401);
		expect((await post(good, { type: 'text/plain' })).status).toBe(415);
		expect((await post('{not json')).status).toBe(400);
		expect((await post(JSON.stringify(batch([])))).status).toBe(400);
		expect((await post('x'.repeat(9000))).status).toBe(413);
		expect(stored()).toBe(0);
		const limits = db.raw.prepare(`SELECT COUNT(*) AS n FROM self_limits`).get() as { n: number };
		expect(limits.n).toBe(0);
	});

	it('says 429 once the day is used up', async () => {
		for (let i = 0; i < SELF_LIMITS.vitals; i++) await post(good);
		expect((await post(good)).status).toBe(429);
	});
});
