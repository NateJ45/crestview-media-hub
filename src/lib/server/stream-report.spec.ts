// The stream report: typed rows, the merge rule (a typed number always stands), the YouTube
// adapter against a fake, the gate and the off switch, and that the tables hold counts only.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	mergeSample,
	parseCount,
	parseWatch,
	streamSentence,
	trendWords,
	watchWords,
	weeklyTrend,
	type StreamRow
} from '#lib/stream.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	applySample,
	archiveStreamRow,
	hoursAfterDay,
	listStream,
	restoreStreamRow,
	maybePullStream,
	saveStreamRow,
	streamHealthOn,
	streamOn
} from './stream-report';
import { STREAM_SOURCES, youtubeSource, type StreamSource } from './stream-sources';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const row = (o: Partial<StreamRow> = {}): StreamRow => ({
	date: '2026-11-29',
	service: '',
	platform: 'youtube',
	peak: null,
	views24h: null,
	views7d: null,
	avgWatchSeconds: null,
	source: 'manual',
	updatedAt: '',
	...o
});

const typed = {
	date: '2026-11-29',
	service: '',
	platform: 'youtube',
	peak: '42',
	views24h: '120',
	views7d: '',
	watch: ''
};

describe('parsing', () => {
	it('reads counts, empties and bad input', () => {
		expect(parseCount('1,204')).toEqual({ ok: true, value: 1204 });
		expect(parseCount(' ')).toEqual({ ok: true, value: null });
		expect(parseCount('12x')).toEqual({ ok: false });
		expect(parseCount('-3')).toEqual({ ok: false });
	});
	it('reads watch time as minutes or m:ss', () => {
		expect(parseWatch('12')).toEqual({ ok: true, value: 720 });
		expect(parseWatch('12.5')).toEqual({ ok: true, value: 750 });
		expect(parseWatch('12:30')).toEqual({ ok: true, value: 750 });
		expect(parseWatch('12:75')).toEqual({ ok: false });
		expect(watchWords(750)).toBe('12 min 30 sec');
	});
});

describe('mergeSample', () => {
	it('raises the peak only and fills only empty windows', () => {
		const have = { peak: 50, views24h: 99, views7d: null };
		expect(mergeSample(have, { concurrent: 40, totalViews: 500 }, 30)).toEqual(have);
		expect(mergeSample(have, { concurrent: 60, totalViews: 500 }, 30).peak).toBe(60);
		expect(mergeSample(have, { concurrent: null, totalViews: 700 }, 170).views7d).toBe(700);
		expect(mergeSample(have, { concurrent: null, totalViews: 700 }, 100).views7d).toBeNull();
	});
	it('does not take a 24 hour count before the day is over', () => {
		expect(mergeSample(null, { concurrent: 10, totalViews: 80 }, 5)).toEqual({
			peak: 10,
			views24h: null,
			views7d: null
		});
	});
});

describe('words and trend', () => {
	it('says what is known and nothing else', () => {
		expect(streamSentence([row()])).toBe('');
		expect(streamSentence([row({ peak: 42, views24h: 120 })])).toContain('42 watching');
	});
	it('takes the highest peak across platforms, never the sum', () => {
		const t = weeklyTrend([
			row({ peak: 40 }),
			row({ platform: 'subsplash', peak: 25 }),
			row({ date: '2026-12-06', peak: 50, views24h: 10 })
		]);
		expect(t.map((p) => p.peak)).toEqual([40, 50]);
		expect(trendWords(t)).toMatch(/above/);
		expect(trendWords([t[0]])).toBe('');
	});
});

describe('typed rows', () => {
	it('saves, replaces and archives, and refuses bad input', async () => {
		expect(await saveStreamRow(db, typed, 'Pat', '2026-12-04')).toEqual({ ok: true });
		await saveStreamRow(db, { ...typed, peak: '55' }, 'Pat', '2026-12-04');
		const rows = await streamOn(db, '2026-11-29');
		expect(rows).toHaveLength(1);
		expect(rows[0].peak).toBe(55);
		expect(rows[0].source).toBe('manual');
		const bad = await saveStreamRow(db, { ...typed, peak: 'lots' }, 'Pat', '2026-12-04');
		expect(bad.ok).toBe(false);
		expect(
			(await saveStreamRow(db, { ...typed, date: '2026-12-20' }, 'Pat', '2026-12-04')).ok
		).toBe(false);
		expect(
			(await saveStreamRow(db, { ...typed, peak: '', views24h: '' }, 'Pat', '2026-12-04')).ok
		).toBe(false);
		expect(
			await archiveStreamRow(db, { date: '2026-11-29', service: '', platform: 'youtube' }, 'Pat')
		).toBe(true);
		expect(await listStream(db, '2026-01-01')).toHaveLength(0);
		const key = { date: '2026-11-29', service: '', platform: 'youtube' };
		expect(await restoreStreamRow(db, key, 'Pat')).toBe(true);
		expect(await listStream(db, '2026-01-01')).toHaveLength(1);
		expect(await restoreStreamRow(db, key, 'Pat')).toBe(false);
		const audits = db.raw.prepare(`SELECT detail FROM audit WHERE action LIKE 'stream.%'`).all();
		expect(JSON.stringify(audits)).not.toMatch(/Pat/);
	});

	it('keeps counts only: no name or text columns beyond the label and the author', () => {
		const cols = db.raw.prepare(`PRAGMA table_info(stream_stats)`).all() as { name: string }[];
		expect(cols.map((c) => c.name).sort()).toEqual(
			[
				'archived_at',
				'archived_by',
				'avg_watch_seconds',
				'date',
				'peak_viewers',
				'platform',
				'service',
				'source',
				'updated_at',
				'updated_by',
				'views_24h',
				'views_7d'
			].sort()
		);
	});
});

describe('a source never overwrites a typed number', () => {
	it('fills only empty fields and raises the peak', async () => {
		await saveStreamRow(db, { ...typed, peak: '50', views24h: '' }, 'Pat', '2026-12-04');
		const now = new Date('2026-12-01T10:00:00Z');
		await applySample(
			db,
			'youtube',
			'2026-11-29',
			{ service: '', concurrent: 30, totalViews: 200 },
			now
		);
		let r = (await streamOn(db, '2026-11-29'))[0];
		expect(r.peak).toBe(50);
		expect(r.views24h).toBe(200);
		await applySample(
			db,
			'youtube',
			'2026-11-29',
			{ service: '', concurrent: 90, totalViews: 999 },
			now
		);
		r = (await streamOn(db, '2026-11-29'))[0];
		expect(r.peak).toBe(90);
		expect(r.views24h).toBe(200);
		expect(r.source).toBe('manual');
	});
});

describe('YouTube adapter against a fake', () => {
	const env = { YOUTUBE_API_KEY: 'k', YOUTUBE_CHANNEL_ID: 'UC' + 'a'.repeat(22) };
	const fake = (started: string, viewers = '31', count = '400'): typeof fetch =>
		(async (url: string) =>
			new Response(
				JSON.stringify(
					String(url).includes('/playlistItems')
						? { items: [{ contentDetails: { videoId: 'abcdefgh123' } }] }
						: {
								items: [
									{
										statistics: { viewCount: count },
										liveStreamingDetails: { actualStartTime: started, concurrentViewers: viewers }
									}
								]
							}
				)
			)) as unknown as typeof fetch;

	it('is off until both secrets are set', () => {
		expect(youtubeSource.enabled({})).toBe(false);
		expect(youtubeSource.enabled({ YOUTUBE_API_KEY: 'k' })).toBe(false);
		expect(youtubeSource.enabled({ YOUTUBE_API_KEY: 'k', YOUTUBE_CHANNEL_ID: 'nope' })).toBe(false);
		expect(youtubeSource.enabled(env)).toBe(true);
		expect(STREAM_SOURCES.every((s) => !s.enabled({}))).toBe(true);
	});
	it('reads counts for the church day only', async () => {
		const s = await youtubeSource.sample(env, '2026-11-29', fake('2026-11-29T15:00:00Z'));
		expect(s).toEqual([{ service: '', concurrent: 31, totalViews: 400 }]);
		expect(await youtubeSource.sample(env, '2026-11-22', fake('2026-11-29T15:00:00Z'))).toEqual([]);
	});
	it('returns nothing, not an error, when the API fails', async () => {
		const boom = (async () => {
			throw new Error('down');
		}) as unknown as typeof fetch;
		expect(await youtubeSource.sample(env, '2026-11-29', boom)).toEqual([]);
		const no = (async () => new Response('x', { status: 403 })) as unknown as typeof fetch;
		expect(await youtubeSource.sample(env, '2026-11-29', no)).toEqual([]);
	});
});

describe('the pull', () => {
	const src = (samples: Parameters<typeof applySample>[3][]): StreamSource => ({
		id: 'youtube',
		enabled: () => true,
		sample: async () => samples
	});
	const seedService = (date: string) =>
		db.raw.prepare('INSERT INTO services (id, date, sort) VALUES (?, ?, 1)').run('s1', date);

	it('does nothing with no source switched on', async () => {
		expect(await maybePullStream(db, {}, new Date('2026-11-29T15:10:00Z'))).toBe(0);
	});
	it('never throws, even when a source does', async () => {
		const bad: StreamSource = {
			id: 'youtube',
			enabled: () => true,
			sample: async () => {
				throw new Error('x');
			}
		};
		expect(await maybePullStream(db, {}, new Date('2026-11-29T15:00:00Z'), [bad])).toBe(0);
	});
	it('records the peak while the day is live and holds back outside the gate', async () => {
		seedService('2026-11-29');
		const live = new Date('2026-11-29T15:20:00Z'); // 10:20 am church time
		const wrote = await maybePullStream(db, {}, live, [
			src([{ service: '', concurrent: 33, totalViews: 90 }])
		]);
		const rows = await streamOn(db, '2026-11-29');
		expect(wrote).toBe(1);
		expect(rows[0].peak).toBe(33);
		const night = new Date('2026-11-30T02:20:00Z'); // 9:20 pm, not the first five minutes
		expect(
			await maybePullStream(db, {}, night, [src([{ service: '', concurrent: 99, totalViews: 90 }])])
		).toBe(0);
	});
});

describe('stream health from the booth bridge', () => {
	const ev = (at: string, kind: string, n = 0) =>
		db.raw
			.prepare('INSERT INTO booth_events (at, day, kind, n) VALUES (?, ?, ?, ?)')
			.run(at, '2026-11-29', kind, n);
	it('is empty until OBS streamed, and never throws', async () => {
		expect(await streamHealthOn(db, '2026-11-29')).toEqual([]);
		expect(await streamHealthOn(db, 'not-a-day')).toEqual([]);
	});
	it('gives the summary and each stop in church time, counts and times only', async () => {
		ev('2026-11-29T14:30:00Z', 'stream-start');
		ev('2026-11-29T15:12:00Z', 'drop', 12);
		ev('2026-11-29T15:42:00Z', 'stream-stop');
		const lines = (await streamHealthOn(db, '2026-11-29')).map((l) => l.line);
		expect(lines[0]).toBe('The stream ran 1h 12m, 12 frames dropped.');
		expect(lines[1]).toBe('The stream stopped at 10:42 am.');
	});
});

describe('time helper', () => {
	it('counts hours from the end of the church day', () => {
		expect(hoursAfterDay('2026-11-29', new Date('2026-12-01T05:00:00Z'))).toBe(24);
	});
});
