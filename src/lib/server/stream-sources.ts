// Where stream numbers can come from besides a leader typing them (docs/REFERENCE.md "Stream report",
// docs/SWITCH.md "Stream report"). Each source is OFF until its Worker secret is set, takes
// `fetch` as an argument so tests use a fake, reads counts only (never a viewer name or a
// comment) and never throws. A person's typed number always stands (`mergeSample`).
import type { Platform } from '#lib/stream.js';
import { CHURCH_TZ } from '#lib/service-status.js';

export interface StreamEnv {
	YOUTUBE_API_KEY?: string;
	YOUTUBE_CHANNEL_ID?: string;
}

export interface StreamSample {
	/** Church-time service label ('' when one stream that day, else its start like "9:30 am"). */
	service: string;
	/** Watching right now (only while live). */
	concurrent: number | null;
	/** Total views so far. */
	totalViews: number | null;
}

export interface StreamSource {
	id: Platform;
	/** On only when the secrets are set. */
	enabled(env: StreamEnv): boolean;
	/** Samples for one church-time day. Empty on any problem. */
	sample(env: StreamEnv, date: string, fetchImpl: typeof fetch): Promise<StreamSample[]>;
}

const churchDay = (iso: string): string =>
	new Intl.DateTimeFormat('en-CA', { timeZone: CHURCH_TZ }).format(new Date(iso));

const churchClock = (iso: string): string =>
	new Intl.DateTimeFormat('en-US', {
		timeZone: CHURCH_TZ,
		hour: 'numeric',
		minute: '2-digit'
	})
		.format(new Date(iso))
		.toLowerCase();

interface YtVideo {
	statistics?: { viewCount?: string };
	liveStreamingDetails?: { actualStartTime?: string; concurrentViewers?: string };
	snippet?: { publishedAt?: string };
}

const num = (v: string | undefined): number | null => {
	if (v === undefined) return null;
	const n = Number(v);
	return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
};

/**
 * YouTube Data API v3, read only, API key only (no OAuth): the channel's uploads list (1 unit),
 * then the videos' statistics and live details (1 unit). The Data API has no peak or watch time
 * (that is the Analytics API behind OAuth), so the peak is the highest `concurrentViewers` the
 * 5-minute pull saw while live, and watch time stays a typed number.
 */
export const youtubeSource: StreamSource = {
	id: 'youtube',
	enabled: (env) => !!env.YOUTUBE_API_KEY && /^UC[\w-]{20,}$/.test(env.YOUTUBE_CHANNEL_ID ?? ''),
	async sample(env, date, fetchImpl) {
		try {
			const key = env.YOUTUBE_API_KEY!;
			const playlist = `UU${env.YOUTUBE_CHANNEL_ID!.slice(2)}`;
			const base = 'https://www.googleapis.com/youtube/v3';
			const items = await fetchImpl(
				`${base}/playlistItems?part=contentDetails&maxResults=15&playlistId=${encodeURIComponent(playlist)}&key=${encodeURIComponent(key)}`
			);
			if (!items.ok) return [];
			const ids = (
				(await items.json()) as { items?: { contentDetails?: { videoId?: string } }[] }
			).items
				?.map((i) => i.contentDetails?.videoId ?? '')
				.filter((i) => /^[\w-]{6,20}$/.test(i));
			if (!ids?.length) return [];
			const videos = await fetchImpl(
				`${base}/videos?part=statistics,liveStreamingDetails,snippet&id=${ids.join(',')}&key=${encodeURIComponent(key)}`
			);
			if (!videos.ok) return [];
			const list = ((await videos.json()) as { items?: YtVideo[] }).items ?? [];
			const mine = list
				.map((v) => ({
					v,
					at: v.liveStreamingDetails?.actualStartTime ?? ''
				}))
				// Only broadcasts that started that church day: ordinary uploads are not streams.
				.filter((x) => x.at && churchDay(x.at) === date)
				.sort((a, b) => a.at.localeCompare(b.at));
			return mine.map(({ v, at }) => ({
				service: mine.length > 1 ? churchClock(at) : '',
				concurrent: num(v.liveStreamingDetails?.concurrentViewers),
				totalViews: num(v.statistics?.viewCount)
			}));
		} catch {
			return [];
		}
	}
};

/**
 * Subsplash seam. Another session is building a read for /watch; when its client has merged,
 * make `enabled` check its secret and `sample` call it (counts only). Off until then.
 */
export const subsplashSource: StreamSource = {
	id: 'subsplash',
	enabled: () => false,
	sample: async () => []
};

export const STREAM_SOURCES: readonly StreamSource[] = [youtubeSource, subsplashSource];
