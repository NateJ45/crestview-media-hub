// The Giphy proxy behind GIF search in chat (docs/CHAT-PLAN.md step 6, docs/REFERENCE.md "Team chat").
// Giphy's public API: GET https://api.giphy.com/v1/gifs/search (api_key, q, limit, offset, rating)
// and /v1/gifs/trending (api_key, limit, offset, rating); `rating` is always `g`, set here and
// never taken from the client. The key is the Worker secret GIPHY_API_KEY. Nothing here logs a
// query or stores one; the reply is cut down by `sanitiseHits` (src/lib/giphy.ts).
import { GIPHY_PAGE, sanitiseHits, type GifHit } from '#lib/giphy.js';

const BASE = 'https://api.giphy.com/v1/gifs';
/** The strictest Giphy rating. A constant: no caller can change it. */
export const GIPHY_RATING = 'g';

export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

/** Trending barely changes: keep one answer per page for a few minutes inside the Worker. */
const TRENDING_MS = 5 * 60_000;
const trending = new Map<number, { at: number; hits: GifHit[] }>();

/** Searches per person: a calm cap per minute, kept in the Worker (no query is ever written down). */
const LIMIT_PER_MINUTE = 20;
const recent = new Map<string, number[]>();

/** True while this person is under their per-minute cap, and counts the call. */
export function allowSearch(person: string, now = Date.now()): boolean {
	const since = now - 60_000;
	const hits = (recent.get(person) ?? []).filter((t) => t > since);
	if (hits.length >= LIMIT_PER_MINUTE) {
		recent.set(person, hits);
		return false;
	}
	hits.push(now);
	recent.set(person, hits);
	if (recent.size > 500)
		for (const [k, v] of recent) if (!v.some((t) => t > since)) recent.delete(k);
	return true;
}

/** For tests: forget the rate-limit and trending memory. */
export function resetGiphyMemory() {
	recent.clear();
	trending.clear();
}

/**
 * Search (or, with no words, trending). Returns the picker's hits or null when Giphy did not
 * answer well. The words only travel in the request to Giphy.
 */
export async function giphyHits(
	key: string,
	q: string,
	offset: number,
	fetcher: Fetcher = fetch,
	now = Date.now()
): Promise<GifHit[] | null> {
	if (!q) {
		const kept = trending.get(offset);
		if (kept && now - kept.at < TRENDING_MS) return kept.hits;
	}
	const p = new URLSearchParams({ api_key: key });
	if (q) p.set('q', q);
	p.set('limit', String(GIPHY_PAGE));
	p.set('offset', String(offset));
	p.set('rating', GIPHY_RATING);
	let res: Response;
	try {
		res = await fetcher(`${BASE}/${q ? 'search' : 'trending'}?${p}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(5000)
		});
	} catch {
		return null;
	}
	if (!res.ok) return null;
	const hits = sanitiseHits(await res.json().catch(() => null));
	if (!q) trending.set(offset, { at: now, hits });
	return hits;
}
