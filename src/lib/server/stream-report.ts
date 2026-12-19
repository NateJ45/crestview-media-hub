// The stream report on the server (docs/REFERENCE.md "Stream report", table `stream_stats`). Counts and
// words only: no viewer names, no comment text, nothing public. A leader types a row (the
// always-works path) or a source fills it from the 5-minute pull; a typed number is never
// overwritten. Routes check `stream.read` or `stream.edit`. Never emailed, nothing to the Sheet.
import { byDayThenService } from '#lib/service-sort.js';
import {
	isPlatform,
	mergeSample,
	parseCount,
	parseWatch,
	type Platform,
	type StreamHealthLine,
	type StreamRow
} from '#lib/stream.js';
import { streamLine, streamSummary } from '#lib/booth.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { streamEvents } from './booth.js';
import { addDays, audit, servicesInRange, todayIso } from './db.js';
import { STREAM_SOURCES, type StreamEnv, type StreamSource } from './stream-sources.js';

interface Raw {
	date: string;
	service: string;
	platform: string;
	peak_viewers: number | null;
	views_24h: number | null;
	views_7d: number | null;
	avg_watch_seconds: number | null;
	source: string;
	updated_at: string;
}

const toRow = (r: Raw): StreamRow | null =>
	isPlatform(r.platform)
		? {
				date: r.date,
				service: r.service,
				platform: r.platform,
				peak: r.peak_viewers,
				views24h: r.views_24h,
				views7d: r.views_7d,
				avgWatchSeconds: r.avg_watch_seconds,
				source: r.source,
				updatedAt: r.updated_at
			}
		: null;

/** Oldest first, and the earlier service first on each day. */
const inOrder = (rows: StreamRow[]) => byDayThenService(rows, (r) => r);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Live rows from `from` on, oldest first. */
export async function listStream(db: D1Database, from: string): Promise<StreamRow[]> {
	const { results } = await db
		.prepare(
			`SELECT * FROM stream_stats WHERE date >= ? AND archived_at IS NULL ORDER BY date, service, platform`
		)
		.bind(from)
		.all<Raw>();
	return inOrder(results.map(toRow).filter((r): r is StreamRow => !!r));
}

export async function streamOn(db: D1Database, date: string): Promise<StreamRow[]> {
	if (!DAY.test(date)) return [];
	const { results } = await db
		.prepare(
			`SELECT * FROM stream_stats WHERE date = ? AND archived_at IS NULL ORDER BY service, platform`
		)
		.bind(date)
		.all<Raw>();
	return inOrder(results.map(toRow).filter((r): r is StreamRow => !!r));
}

/**
 * How the stream itself ran, from the booth bridge's OBS timeline (booth_events, counts and times
 * only): the day's one-line summary and each time it stopped. Empty when OBS never streamed that
 * day. Leaders only (the caller checks stream.read); a failure here never costs the report.
 */
export async function streamHealthOn(db: D1Database, date: string): Promise<StreamHealthLine[]> {
	if (!DAY.test(date)) return [];
	try {
		const events = await streamEvents(db, date);
		const summary = streamSummary(events);
		if (!summary) return [];
		const clock = (iso: string) =>
			new Intl.DateTimeFormat('en-US', {
				timeZone: CHURCH_TZ,
				hour: 'numeric',
				minute: '2-digit'
			})
				.format(new Date(iso))
				.toLowerCase();
		return [
			{ date, at: '', kind: 'summary', line: streamLine(summary) },
			...events
				.filter((e) => e.kind === 'stream-stop')
				.map((e) => ({
					date,
					at: e.at,
					kind: 'stopped',
					line: `The stream stopped at ${clock(e.at)}.`
				}))
		];
	} catch {
		return [];
	}
}

export interface StreamInput {
	date: string;
	service: string;
	platform: string;
	peak: string;
	views24h: string;
	views7d: string;
	watch: string;
}

/** A leader types or corrects one row. Typed values replace what is stored (including a source's). */
export async function saveStreamRow(
	db: D1Database,
	v: StreamInput,
	by: string,
	today = todayIso(),
	now = new Date()
): Promise<{ ok: true } | { ok: false; message: string }> {
	if (!DAY.test(v.date) || v.date > today)
		return { ok: false, message: 'Pick a Sunday that has already happened.' };
	if (!isPlatform(v.platform)) return { ok: false, message: 'Pick where it streamed.' };
	const service = v.service.trim().slice(0, 24);
	const peak = parseCount(v.peak);
	const d1 = parseCount(v.views24h);
	const d7 = parseCount(v.views7d);
	const watch = parseWatch(v.watch);
	if (!peak.ok || !d1.ok || !d7.ok)
		return { ok: false, message: 'Type the numbers as digits, or leave them empty.' };
	if (!watch.ok)
		return {
			ok: false,
			message: 'Type watch time as minutes (12 or 12.5) or minutes:seconds (12:30).'
		};
	if (peak.value === null && d1.value === null && d7.value === null && watch.value === null)
		return { ok: false, message: 'Type at least one number.' };
	await db
		.prepare(
			`INSERT INTO stream_stats (date, service, platform, peak_viewers, views_24h, views_7d,
				avg_watch_seconds, source, updated_at, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?)
			 ON CONFLICT (date, service, platform) DO UPDATE SET
				peak_viewers = excluded.peak_viewers, views_24h = excluded.views_24h,
				views_7d = excluded.views_7d, avg_watch_seconds = excluded.avg_watch_seconds,
				source = 'manual', updated_at = excluded.updated_at, updated_by = excluded.updated_by,
				archived_at = NULL, archived_by = NULL`
		)
		.bind(
			v.date,
			service,
			v.platform,
			peak.value,
			d1.value,
			d7.value,
			watch.value,
			now.toISOString(),
			by
		)
		.run();
	await audit(db, by, 'stream.save', { date: v.date, platform: v.platform });
	return { ok: true };
}

/** Archive, never delete. */
export async function archiveStreamRow(
	db: D1Database,
	k: { date: string; service: string; platform: string },
	by: string,
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE stream_stats SET archived_at = ?, archived_by = ?
			 WHERE date = ? AND service = ? AND platform = ? AND archived_at IS NULL`
		)
		.bind(now.toISOString(), by, k.date, k.service, k.platform)
		.run();
	const changed = (r.meta?.changes ?? 0) > 0;
	if (changed) await audit(db, by, 'stream.archive', { date: k.date, platform: k.platform });
	return changed;
}

/** Undo for Remove. */
export async function restoreStreamRow(
	db: D1Database,
	k: { date: string; service: string; platform: string },
	by: string
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE stream_stats SET archived_at = NULL, archived_by = NULL
			 WHERE date = ? AND service = ? AND platform = ? AND archived_at IS NOT NULL`
		)
		.bind(k.date, k.service, k.platform)
		.run();
	const changed = (r.meta?.changes ?? 0) > 0;
	if (changed) await audit(db, by, 'stream.restore', { date: k.date, platform: k.platform });
	return changed;
}

/** Hours since the church day `date` ended (midnight at the start of the next day, about). */
export const hoursAfterDay = (date: string, now: Date): number =>
	(now.getTime() - Date.parse(`${addDays(date, 1)}T05:00:00Z`)) / 3_600_000;

/** Church-time hour and minute for the gate below. */
function churchHm(now: Date): { h: number; m: number } {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: 'America/New_York',
		hour: '2-digit',
		minute: '2-digit',
		hourCycle: 'h23'
	}).formatToParts(now);
	const g = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
	return { h: g('hour'), m: g('minute') };
}

/**
 * What the 5-minute pull calls. For each service day in the last 10 days it asks every enabled
 * source: while the day is live (6 am to 2 pm church time) every pull, to catch the peak; after
 * that only in the first five minutes of an hour, which is enough for the 24 hour and 7 day
 * windows. Never throws, and a source that fails costs nothing.
 */
export async function maybePullStream(
	db: D1Database,
	env: StreamEnv,
	now = new Date(),
	sources: readonly StreamSource[] = STREAM_SOURCES,
	fetchImpl: typeof fetch = fetch
): Promise<number> {
	try {
		const live = sources.filter((s) => s.enabled(env));
		if (!live.length) return 0;
		const today = todayIso(now);
		const { h, m } = churchHm(now);
		const liveWindow = h >= 6 && h < 14;
		const hourly = m < 5;
		if (!hourly && !liveWindow) return 0;
		const rows = await servicesInRange(db, addDays(today, -10), today);
		const days = [...new Set(rows.map((r) => r.date.slice(0, 10)))].sort();
		let wrote = 0;
		for (const date of days) {
			// Off the live day, only the hourly beat; on it, every pull.
			if (date === today ? !liveWindow : !hourly) continue;
			for (const source of live) {
				const samples = await source.sample(env, date, fetchImpl).catch(() => []);
				for (const s of samples) {
					wrote += await applySample(db, source.id, date, s, now);
				}
			}
		}
		return wrote;
	} catch (e) {
		console.error('[stream] pull failed', (e as Error).message);
		return 0;
	}
}

/** Merges one sample into its row. Returns 1 when something changed. */
export async function applySample(
	db: D1Database,
	platform: Platform,
	date: string,
	s: { service: string; concurrent: number | null; totalViews: number | null },
	now: Date
): Promise<number> {
	const found = await db
		.prepare(
			`SELECT * FROM stream_stats WHERE date = ? AND service = ? AND platform = ? AND archived_at IS NULL`
		)
		.bind(date, s.service, platform)
		.first<Raw>();
	const row = found ? toRow(found) : null;
	const next = mergeSample(row, s, hoursAfterDay(date, now));
	if (
		row &&
		next.peak === row.peak &&
		next.views24h === row.views24h &&
		next.views7d === row.views7d
	)
		return 0;
	if (!row && next.peak === null && next.views24h === null && next.views7d === null) return 0;
	await db
		.prepare(
			`INSERT INTO stream_stats (date, service, platform, peak_viewers, views_24h, views_7d,
				source, updated_at, updated_by)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
			 ON CONFLICT (date, service, platform) DO UPDATE SET
				peak_viewers = excluded.peak_viewers, views_24h = excluded.views_24h,
				views_7d = excluded.views_7d, updated_at = excluded.updated_at`
		)
		.bind(
			date,
			s.service,
			platform,
			next.peak,
			next.views24h,
			next.views7d,
			platform,
			now.toISOString(),
			platform
		)
		.run();
	return 1;
}
