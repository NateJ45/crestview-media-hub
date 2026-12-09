// Which pages may be shown from an earlier copy while a fresh one loads (revisits feel
// instant), and the in-tab store that does it. Shared by the page (hooks.client.ts) and the
// service worker (sw/cache.ts); tested in instant.spec.ts. docs/REFERENCE.md "Install and push",
// docs/PERFORMANCE.md "Instant revisits, 2026-12-04".
//
// Two layers, one rule: a stale copy is only a first paint. The fresh data always follows in the
// same visit and replaces it in place (invalidateAll, no animation, so nothing jumps), and a
// copy is never shown for anything someone acts on (the live Sunday, the checklist, cover asks,
// slot edits, forms): those are simply not on the lists below.

export const FRESH_HEADER = 'x-cv-fresh';
export const STALE_HEADER = 'x-cv-stale';
export const WHO_HEADER = 'x-cv-who';
const DATA = '/__data.json';

/** The page a data request is for. */
export const dataPagePath = (pathname: string): string =>
	pathname.endsWith(DATA) ? pathname.slice(0, -DATA.length) || '/' : pathname;

/**
 * Pages whose copy the service worker may keep and show first, even after a reload. A subset of
 * what it already keeps for offline use (cache.ts `isSavedPath`): the guides and "Something's
 * wrong". They hold published words only: no contact details, away dates, under-18 data or
 * anything a person is asked to act on. Not My Sundays, This Sunday or the checklist.
 */
export function isInstantSaved(path: string): boolean {
	if (path === '/wiki/library/record') return false; // a form
	return path === '/wiki' || path.startsWith('/wiki/') || path === '/my/help';
}

/**
 * Pages whose last data may be shown first from the tab's own memory (gone on reload, on
 * sign-out and on a change of person, never written to disk). Read pages only. Not here, so
 * always loaded fresh: /my (cover asks), This Sunday, the order, the checklist, "I'm here",
 * cover and swaps, availability, check-in, problems, details, settings, For you, quizzes and
 * exams, the live run, and in /admin the Today queue, Schedule, Roster, Setup, People,
 * Enquiries, Faults, Shoots, Events, Training, Away, Draft and Live. Also fresh: every editor,
 * detail or form page (admin media, staff, emails, the lesson and path pages, the guide record
 * form, the detail level under a content area): only the plain lists and reports below.
 */
export function isInstantMemory(path: string): boolean {
	if (/\/(live|quiz|exam|record)(\/|$)/.test(path)) return false;
	if (isInstantSaved(path)) return true;
	// Read-only lists and reports only: a page with a form, an editor or a detail view loads
	// fresh, because a refresh behind a stale copy could re-seed fields while someone types.
	return (
		[
			'/my/news',
			'/my/rota',
			'/my/team',
			'/my/gear',
			// Read-only since they were built: the series cards, the brand kit (its editor is under
			// /admin/content/brand) and the leaders' index of pages.
			'/my/series',
			'/my/brand',
			'/admin/all',
			'/my/learn',
			'/my/learn/library',
			'/my/learn/progress',
			'/my/learn/terms',
			'/worship-team/news',
			'/worship-team/order'
		].includes(path) ||
		/^\/admin\/(health|report|logs|content|wiki|pages|courses|checklists|news|meetings|paths|panic|gear)$/.test(
			path
		)
	);
}

/**
 * Pages worth getting ready before anyone asks (hooks.client.ts warms them in a quiet moment,
 * only where the frame shows a link to them): the frame's own read places, a subset of
 * `isInstantMemory`. Never a page whose load records the visit (Team news marks itself seen),
 * so getting a page ready never changes anything.
 */
export const WARM_PATHS: readonly string[] = [
	'/my/rota',
	'/my/team',
	'/my/gear',
	'/my/series',
	'/my/brand',
	'/my/learn',
	'/my/learn/library',
	'/my/learn/progress',
	'/my/help',
	'/wiki',
	'/worship-team/order',
	'/admin/health',
	'/admin/report',
	'/admin/content',
	'/admin/gear'
];

/**
 * Writes that change nothing a kept page shows in a way that matters before its fresh data
 * lands (every copy shown is followed by a fresh read in the same visit): chat, read and seen
 * markers, reading progress, presence, push bookkeeping, search feedback, live captions. They
 * leave the tab's copies alone; every other write still drops them all.
 */
export function isQuietWrite(path: string): boolean {
	return (
		path.startsWith('/my/chat/') ||
		path.startsWith('/push/') ||
		path.startsWith('/search.json/') ||
		path.startsWith('/captions/') ||
		[
			'/my/home/mark',
			'/my/learn/mark',
			'/my/learn/reading',
			'/my/learn/xp',
			'/my/thanks/seen',
			'/my/nav/group',
			'/tours/mark',
			'/wiki/helpful.json',
			'/csp-report'
		].includes(path)
	);
}

export interface InstantEntry {
	body: string;
	status: number;
	type: string;
	at: number;
}

export interface InstantDeps {
	fetch: typeof fetch;
	now: () => number;
	origin: string;
	/** The fresh data differs from what was shown: reload this page's data. */
	onFresh: (path: string) => void;
	/** A write dropped every copy (hooks.client.ts gets the frame's places ready again). */
	onClear?: () => void;
}

export const TTL_MS = 5 * 60_000;
export const MAX_ENTRIES = 30;
export const MAX_BYTES = 1_000_000;
/** After a refresh starts, reads skip the store for this long. */
export const FRESH_WINDOW_MS = 4000;

/** One entry per data URL, including SvelteKit's invalidated pattern (it decides which nodes
 *  come back as "skip", so a copy is only right for the same pattern). */
export function dataKey(url: URL): string {
	const u = new URL(url);
	u.searchParams.sort();
	return u.pathname + u.search;
}

function cacheable(res: Response, body: string): boolean {
	return (
		res.ok &&
		!res.redirected &&
		!res.headers.has(STALE_HEADER) &&
		body.length <= MAX_BYTES &&
		!body.includes('"type":"redirect"') &&
		!body.includes('"type":"error"')
	);
}

/** A `fetch` that shows the tab's last copy of a read page's data at once and quietly gets the
 *  fresh one. Everything it does not recognise goes straight through. */
export function createInstantFetch(deps: InstantDeps) {
	const store = new Map<string, InstantEntry>();
	let owner: string | null = null;
	// The page being refreshed in place, and until when its reads skip the store. Other pages'
	// copies stay usable: a press elsewhere during a refresh is still answered at once.
	let freshPath: string | null = null;
	let freshUntil = 0;

	const clear = () => {
		store.clear();
		owner = null;
	};

	function note(res: Response) {
		const who = res.headers.get(WHO_HEADER);
		if (!who) return;
		if (owner && who !== owner) store.clear();
		owner = who;
	}

	function put(key: string, res: Response, body: string) {
		if (!cacheable(res, body)) return;
		store.delete(key);
		store.set(key, {
			body,
			status: res.status,
			type: res.headers.get('content-type') ?? 'application/json',
			at: deps.now()
		});
		while (store.size > MAX_ENTRIES) store.delete(store.keys().next().value as string);
	}

	async function revalidate(url: URL, key: string, shown: InstantEntry) {
		try {
			const res = await deps.fetch(url.href, { headers: { [FRESH_HEADER]: '1' } });
			note(res);
			const body = await res.clone().text();
			if (!cacheable(res, body)) {
				store.delete(key);
				return;
			}
			put(key, res, body);
			if (body !== shown.body) deps.onFresh(dataPagePath(url.pathname));
		} catch {
			// Offline or failed: what is shown stays; the next visit asks again.
		}
	}

	const instantFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const req = input instanceof Request ? input : null;
		const href = req ? req.url : String(input);
		const method = (init?.method ?? req?.method ?? 'GET').toUpperCase();
		let url: URL;
		try {
			url = new URL(href, deps.origin);
		} catch {
			return deps.fetch(input, init);
		}
		if (url.origin !== deps.origin) return deps.fetch(input, init);
		// Anything written (a form, a tick, a sign-in or out) drops every copy: the next view
		// of each page loads fresh, so a person never sees their own change missing.
		// Background marks and chat (isQuietWrite) are not such a change and leave the copies be.
		if (method !== 'GET') {
			if (!isQuietWrite(url.pathname)) {
				const had = store.size > 0;
				clear();
				if (had) deps.onClear?.();
			}
			return deps.fetch(input, init);
		}
		if (!url.pathname.endsWith(DATA) || !isInstantMemory(dataPagePath(url.pathname))) {
			return deps.fetch(input, init);
		}
		const key = dataKey(url);
		const hit = store.get(key);
		const fresh = deps.now() < freshUntil && dataPagePath(url.pathname) === freshPath;
		if (hit && !fresh && deps.now() - hit.at < TTL_MS) {
			void revalidate(url, key, hit);
			return new Response(hit.body, { status: hit.status, headers: { 'content-type': hit.type } });
		}
		if (hit) store.delete(key);
		const res = await deps.fetch(
			url.href,
			fresh ? { ...init, headers: { ...(init?.headers as object), [FRESH_HEADER]: '1' } } : init
		);
		note(res);
		// Read a copy for the store without holding back the response (it may stream).
		void res
			.clone()
			.text()
			.then((body) => put(key, res, body))
			.catch(() => {});
		return res;
	};

	return {
		fetch: instantFetch,
		/** Reload this page's data now: reads skip the store for a moment and ask for fresh. */
		beginRefresh(path: string) {
			freshPath = path;
			freshUntil = deps.now() + FRESH_WINDOW_MS;
		},
		clear,
		size: () => store.size
	};
}
