// Shared state for the hub search palette (WikiSearch.svelte, mounted once in AppShell for
// the signed-in areas). Any page opens it with openSearch(); the list (/search.json, built
// for this person's roles) is fetched once per visit and kept.
import type { SearchIndex } from '#lib/search/types.js';

export const searchState = $state<{
	open: boolean;
	query: string;
	opener: HTMLElement | null;
	index: SearchIndex | null;
	status: 'idle' | 'loading' | 'ready' | 'failed';
	/** The list came from the copy saved on this device, not the network. */
	offline: boolean;
}>({ open: false, query: '', opener: null, index: null, status: 'idle', offline: false });

export const SEARCH_URL = '/search.json';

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

/** Fetch the list once. Offline: the service worker (or the cache) hands back the last copy. */
export async function loadEntries(force = false): Promise<void> {
	if (!force && (searchState.status === 'ready' || searchState.status === 'loading')) return;
	searchState.status = 'loading';
	try {
		let res: Response | undefined;
		let offline = false;
		try {
			res = await fetch(SEARCH_URL, { credentials: 'same-origin' });
			if (!res.ok) res = undefined;
			// The service worker answers with its saved copy when there is no signal.
			else if (res.headers.get('x-cv-offline') === '1') offline = true;
		} catch {
			res = undefined;
		}
		if (!res && typeof caches !== 'undefined') {
			res = await caches.match(SEARCH_URL);
			offline = !!res;
		}
		if (!res) throw new Error('no copy');
		const body = (await res.json()) as SearchIndex;
		if (!body || !Array.isArray(body.items)) throw new Error('bad copy');
		searchState.index = body;
		searchState.offline = offline;
		searchState.status = 'ready';
	} catch {
		searchState.status = searchState.index ? 'ready' : 'failed';
	}
}
