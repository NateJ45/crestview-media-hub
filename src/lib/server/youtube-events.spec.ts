import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { produceYoutubeEvents } from './youtube-events';

const ENV = { YOUTUBE_API_KEY: 'key-placeholder', YOUTUBE_CHANNEL_ID: 'UC' + 'a'.repeat(22) };
// Church day 2026-12-06 (a Sunday); 15:00 UTC is 10:00 there.
const START = '2026-12-06T14:30:00Z';
const t = (min: number) => new Date(Date.UTC(2026, 11, 6, 15, min));

function fakeYt(video: () => Record<string, unknown> | null) {
	const asked: string[] = [];
	const f = (async (url: string) => {
		asked.push(url);
		if (url.includes('/playlistItems'))
			return new Response(
				JSON.stringify({ items: [{ contentDetails: { videoId: 'vid-placeholder' } }] })
			);
		const v = video();
		return new Response(JSON.stringify({ items: v ? [v] : [] }));
	}) as unknown as typeof fetch;
	return { f, asked };
}

const live = (n: number) => ({
	statistics: { viewCount: '10' },
	liveStreamingDetails: { actualStartTime: START, concurrentViewers: String(n) }
});
const ended = () => ({
	statistics: { viewCount: '120' },
	liveStreamingDetails: { actualStartTime: START }
});

describe('produceYoutubeEvents', () => {
	it('asks nothing when unconfigured', async () => {
		const db = memoryD1();
		const { f, asked } = fakeYt(() => null);
		expect(await produceYoutubeEvents({ db, env: {}, now: t(0), fetch: f })).toEqual([]);
		expect(asked).toEqual([]);
	});

	it('tells live, peak and replay once each, with stable keys', async () => {
		const db = memoryD1();
		let v: Record<string, unknown> = live(40);
		const { f } = fakeYt(() => v);
		const run = (min: number) => produceYoutubeEvents({ db, env: ENV, now: t(min), fetch: f });
		const a = await run(0);
		expect(a).toHaveLength(1);
		expect(a[0]).toMatchObject({ kind: 'yt-live', room: 'crew' });
		expect(a[0].key).toContain('2026-12-06');
		v = live(75);
		expect(await run(5)).toEqual([]);
		v = live(60);
		expect(await run(10)).toEqual([]);
		v = ended();
		const end = await run(15);
		expect(end.map((e) => e.kind)).toEqual(['yt-peak', 'yt-replay']);
		expect(end[0]).toMatchObject({ room: 'leaders', text: 'Peak watching on YouTube was 75' });
		expect(end[1].room).toBe('crew');
		expect(await run(20)).toEqual([]);
	});

	it('rests four minutes between runs', async () => {
		const db = memoryD1();
		const { f, asked } = fakeYt(() => live(5));
		await produceYoutubeEvents({ db, env: ENV, now: t(0), fetch: f });
		const n = asked.length;
		await produceYoutubeEvents({ db, env: ENV, now: t(2), fetch: f });
		expect(asked.length).toBe(n);
	});

	it('never throws on garbage, 500 or a timeout', async () => {
		const bad = [
			() => new Response('nope'),
			() => new Response('{}', { status: 500 }),
			() => {
				throw new DOMException('timed out', 'TimeoutError');
			}
		];
		for (const b of bad) {
			const db = memoryD1();
			const f = (async () => b()) as unknown as typeof fetch;
			expect(await produceYoutubeEvents({ db, env: ENV, now: t(0), fetch: f })).toEqual([]);
		}
	});
});
