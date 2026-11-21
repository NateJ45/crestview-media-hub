// Shared state for the guide search palette (WikiSearch.svelte, mounted once in AppShell).
// Any page opens it with openSearch(); the list of entries is fetched once and kept.
import type { SearchEntry } from '#lib/wiki/types.js';

export const searchState = $state<{
	open: boolean;
	query: string;
	opener: HTMLElement | null;
	entries: SearchEntry[];
	status: 'idle' | 'loading' | 'ready' | 'failed';
}>({ open: false, query: '', opener: null, entries: [], status: 'idle' });

const URL_JSON = '/wiki/search.json';

/** Open the palette, optionally with a first query. Focus goes back to the opener on close. */
export function openSearch(initialQuery = '') {
	const el = typeof document !== 'undefined' ? document.activeElement : null;
	searchState.opener = el instanceof HTMLElement && el !== document.body ? el : null;
	searchState.query = initialQuery;
	searchState.open = true;
	void loadEntries();
}

export function closeSearch() {
	searchState.open = false;
}

/** Fetch the entries once. Offline: the service worker (or the cache) hands back the last copy. */
export async function loadEntries(force = false): Promise<void> {
	if (!force && (searchState.status === 'ready' || searchState.status === 'loading')) return;
	searchState.status = 'loading';
	try {
		let res: Response | undefined;
		try {
			res = await fetch(URL_JSON, { credentials: 'same-origin' });
			if (!res.ok) res = undefined;
		} catch {
			res = undefined;
		}
		if (!res && typeof caches !== 'undefined') res = await caches.match(URL_JSON);
		if (!res) throw new Error('no copy');
		searchState.entries = (await res.json()) as SearchEntry[];
		searchState.status = 'ready';
	} catch {
		searchState.status = searchState.entries.length ? 'ready' : 'failed';
	}
}
