// Streaming helper for page loaders (docs/PERFORMANCE.md "Streaming, 2026-12-04").
//
// A loader awaits what the first screen needs and returns the rest as a promise the page draws
// with `{#await}`. A promise nobody awaits must never reject (an unhandled rejection is a 500
// mid-stream), so `streamed` catches and returns a safe empty value, and the caller keeps its
// `requireCan` check BEFORE it starts the read.
//
// Start the promise at the top of the loader so it runs beside the awaited work, not after it.
//
// `streamedLater` is for the signed-in frame (layout loads): its counts and lists start once the
// response is built, so they never hold up the page's own reads (docs/PERFORMANCE.md "The frame
// load, 2026-12-10"). The frame draws them with `frameValue` (frame-stream.svelte.ts).
import { afterResponse } from './short-cache.js';

/** Run `read` now; on any failure resolve to `empty` instead of rejecting. */
export function streamed<T>(read: () => Promise<T>, empty: T): Promise<T> {
	return (async () => {
		try {
			return await read();
		} catch {
			return empty;
		}
	})();
}

/**
 * Like `streamed`, but the read starts after the response is built (short-cache.ts afterResponse).
 * `first` is for a card in the page itself: its reads go out before the frame's counts and bell.
 */
export function streamedLater<T>(
	read: () => Promise<T>,
	empty: T,
	opts: { first?: boolean } = {}
): Promise<T> {
	return streamed(() => afterResponse(read, opts), empty);
}
