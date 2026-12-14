// YouTube producer (README "Hub integrations"): lines for the crew when the stream goes live and
// the replay is up, and the peak (counts only) for Leaders when it ends. Reads through the
// stream report's `youtubeSource`, so it is off until YOUTUBE_API_KEY and YOUTUBE_CHANNEL_ID are
// set, rests four minutes between runs and never throws. Memory is in hub_state, one row.
import { serviceName } from '#lib/catalog.js';
import { eventKey, type HubEvent } from '#lib/hub-events.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { getState, recently, setState, type Producer } from './hub-events.js';
import { readCapped } from './read-capped.js';
import { youtubeSource, type StreamEnv } from './stream-sources.js';

const STATE_KEY = 'youtube:today';
const REST_MS = 4 * 60_000;
const MAX_BODY = 200_000;

interface ServiceState {
	seen: boolean;
	peak: number;
	peakSent: boolean;
	replaySent: boolean;
}
interface State {
	date: string;
	services: Record<string, ServiceState>;
}

const churchDate = (now: Date): string =>
	new Intl.DateTimeFormat('en-CA', { timeZone: CHURCH_TZ }).format(now);

function parse(raw: string | null, date: string): State {
	try {
		const s = JSON.parse(raw ?? '') as State;
		if (s?.date === date && s.services && typeof s.services === 'object') return s;
	} catch {
		// fall through to a fresh day
	}
	return { date, services: {} };
}

/** `fetch` with a timeout and a size cap on the answer, so the shared source needs neither. */
function guarded(base: typeof fetch): typeof fetch {
	return (async (input: RequestInfo | URL, init?: RequestInit) => {
		const res = await base(input, { ...init, signal: AbortSignal.timeout(8000) });
		if (!res.ok) {
			await res.body?.cancel().catch(() => {});
			return res;
		}
		const bytes = await readCapped(res.body, MAX_BODY);
		if (!bytes) throw new Error('too large');
		return new Response(bytes as unknown as BodyInit, { status: res.status, headers: res.headers });
	}) as typeof fetch;
}

export const produceYoutubeEvents: Producer = async (ctx) => {
	try {
		const env: StreamEnv = {
			YOUTUBE_API_KEY:
				typeof ctx.env.YOUTUBE_API_KEY === 'string' ? ctx.env.YOUTUBE_API_KEY.trim() : '',
			YOUTUBE_CHANNEL_ID:
				typeof ctx.env.YOUTUBE_CHANNEL_ID === 'string' ? ctx.env.YOUTUBE_CHANNEL_ID.trim() : ''
		};
		if (!youtubeSource.enabled(env)) return [];
		if (await recently(ctx.db, STATE_KEY, REST_MS, ctx.now)) return [];
		const date = churchDate(ctx.now);
		const state = parse(await getState(ctx.db, STATE_KEY), date);
		// The state is saved at the end of every look, which also starts the four minute rest.
		const samples = await youtubeSource.sample(env, date, guarded(ctx.fetch));
		const at = ctx.now.toISOString();
		const out: HubEvent[] = [];
		for (const s of samples) {
			const label = s.service || 'main';
			const st = (state.services[label] ??= {
				seen: false,
				peak: 0,
				peakSent: false,
				replaySent: false
			});
			const when = s.service ? ` (${serviceName(s.service)})` : '';
			if (s.concurrent !== null) {
				if (!st.seen) {
					st.seen = true;
					out.push({
						key: eventKey('yt-live', date, label),
						kind: 'yt-live',
						room: 'crew',
						text: `The YouTube stream is live now${when}`,
						at
					});
				}
				st.peak = Math.max(st.peak, s.concurrent);
				continue;
			}
			if (!st.seen) continue;
			if (!st.peakSent) {
				st.peakSent = true;
				if (st.peak > 0)
					out.push({
						key: eventKey('yt-peak', date, label),
						kind: 'yt-peak',
						room: 'leaders',
						text: `Peak watching on YouTube was ${st.peak}`,
						at
					});
			}
			if (!st.replaySent && s.totalViews !== null) {
				st.replaySent = true;
				out.push({
					key: eventKey('yt-replay', date, label),
					kind: 'yt-replay',
					room: 'crew',
					text: `The YouTube replay is up${when}`,
					at
				});
			}
		}
		await setState(ctx.db, STATE_KEY, JSON.stringify(state), ctx.now);
		return out;
	} catch {
		return [];
	}
};
