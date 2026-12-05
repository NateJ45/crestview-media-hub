// Instant revisits (src/lib/instant.ts): the tab shows the last data of a read page at once and
// swaps in the fresh data quietly. A saved copy from the service worker (it says so with
// x-cv-stale) is handled the same way: it shows first, then a refresh replaces it.
import { invalidateAll } from '$app/navigation';
import { createInstantFetch } from '#lib/instant.js';

if (typeof window !== 'undefined') {
	const nativeFetch = window.fetch.bind(window);
	const instant = createInstantFetch({
		fetch: nativeFetch,
		now: () => Date.now(),
		origin: location.origin,
		onFresh: (path) => refresh(path)
	});

	/** Wait for the visit to settle on that page (the data arrives before the URL changes), then
	 *  reload its data in place. Gives up quietly if the person has moved on. */
	function refresh(path: string, tries = 0) {
		if (location.pathname === path) {
			instant.beginRefresh();
			void invalidateAll();
		} else if (tries < 20) {
			setTimeout(() => refresh(path, tries + 1), 150);
		}
	}

	window.fetch = instant.fetch;
	navigator.serviceWorker?.addEventListener('message', (event) => {
		const d = event.data as { type?: string; path?: string } | null;
		if (d?.type === 'cv-fresh' && typeof d.path === 'string') refresh(d.path);
	});
}
