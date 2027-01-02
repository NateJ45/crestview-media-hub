// What the service worker may keep, and how it answers. Plain functions over a given
// `caches` and `fetch`, so the rules are unit tested (cache.spec.ts). src/service-worker
// wires them to the real events. docs/REFERENCE.md "Install and push".
//
// Kept: the app's built files, a few brand files and the offline page; the two web fonts; and,
// for booth Sundays with no signal, ONE signed-in person's own copy of the pages in
// `isSavedPath`. Everything else signed in goes straight to the network and is never stored.
//
// One person only: every signed-in response carries OWNER_HEADER (an opaque mark, set in
// hooks.server.ts). A page is saved only when it carries one; a different mark, a response
// with none, or any sign in or out empties the saved pages first.
//
// Never on a shared computer: a response marked SHARED_HEADER (set in hooks.server.ts when the
// person ticked "This is a shared computer") is not saved and empties what was, so closing the
// browser without signing out leaves nothing behind for the next person, online or not.

import { dataKey, dataPagePath, FRESH_HEADER, isInstantSaved, STALE_HEADER } from '../instant.js';

export const OWNER_HEADER = 'x-cv-who';
export const SHARED_HEADER = 'x-cv-shared';

/** The headers every signed-in response carries for the worker (set in hooks.server.ts). */
export function viewerHeaders(mark: string, shared: boolean): [string, string][] {
	return shared
		? [
				[OWNER_HEADER, mark],
				[SHARED_HEADER, '1']
			]
		: [[OWNER_HEADER, mark]];
}
export const OFFLINE_PAGE = '/offline.html';
export const APP_PREFIX = 'cv-app-';
export const PAGES = 'cv-team-pages-3';
export const FONTS = 'cv-fonts';
/** The cache of earlier builds, which kept more: removed. */
export const OLD_CACHES = ['cv-team-pages', 'cv-team-pages-2'];
/** Whose saved pages these are (the opaque OWNER_HEADER mark). sw/answers.ts reads it too. */
export const OWNER_KEY = '/__sw/owner';

export const BRAND_FILES = ['/icons/icon-192.png', '/favicon.png', '/manifest.webmanifest'];

/**
 * The stores a worker throws away when it takes over (`app` is its own): the files of older builds
 * and OLD_CACHES. Never a newer build's. Two updates can overlap: the newer one is filling its store
 * while this one takes over, and without its files it cannot open the app with no signal. A build is
 * named by its time; a name that is no number is thrown away.
 */
export function staleStores(names: readonly string[], app: string): string[] {
	const built = (name: string) => Number(name.slice(APP_PREFIX.length));
	return names.filter(
		(n) =>
			OLD_CACHES.includes(n) || (n.startsWith(APP_PREFIX) && n !== app && !(built(n) > built(app)))
	);
}
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

const DATA = '/__data.json';

/** The page that also answers from its copy when the hub itself fails (a 5xx). */
const NEXT_SUNDAY = '/my/next-sunday';

/** The page a request is for: SvelteKit asks for a page's data at <page>/__data.json. */
export const pagePath = (pathname: string): string =>
	pathname.endsWith(DATA) ? pathname.slice(0, -DATA.length) || '/' : pathname;

/**
 * The only signed-in things kept: My Sundays, the checklist, the
 * "Something's wrong" cards, the next Sunday, the guides and the search list. Not the team directory, profiles,
 * settings, notifications, the calendar link or anything under /admin.
 */
export function isSavedPath(pathname: string): boolean {
	const p = pagePath(pathname);
	if (p === '/search.json') return true;
	if (p === '/wiki' || p.startsWith('/wiki/')) return true;
	if (p === '/my' || p === '/my/help') return true;
	// The next Sunday: first names, jobs, times and rooms only (docs/REFERENCE.md "Next Sunday offline").
	if (p === NEXT_SUNDAY) return true;
	// The booth map: boxes and cables as the leaders drew them, no contact or private note.
	// The cable schedule is saved too; its CSV download is a file, never a saved page.
	if (p.endsWith('/cables/csv')) return false;
	if (p === '/my/gear/map' || p.startsWith('/my/gear/map/')) return true;
	// The Photo and Video field cards: camera words only, no contact details (docs/REFERENCE.md "Field cards").
	if (p === '/my/shoots/card/photo' || p === '/my/shoots/card/video') return true;
	return (
		(p === '/my/checklist' || p.startsWith('/my/checklist/')) &&
		!p.startsWith('/my/checklist/ticks')
	);
}

/** A saved page in its leaders' view (`?view=manage`) is never kept: it is a leader page. */
export const isSavedUrl = (url: URL): boolean =>
	isSavedPath(url.pathname) && url.searchParams.get('view') !== 'manage';

/** Requests that sign someone in or out: the saved pages go first. */
export function isAuthChange(pathname: string): boolean {
	return (
		pathname.startsWith('/sign-out') ||
		pathname.startsWith('/sign-in') ||
		/^\/api\/auth\/(sign-in|sign-out|sign-up|magic-link|email-otp|passkey\/verify|revoke)/.test(
			pathname
		)
	);
}

/** One cache entry per page and its data, whatever SvelteKit adds to the query. */
export function pageKey(url: URL): string {
	const u = new URL(url);
	u.searchParams.delete('x-sveltekit-invalidated');
	u.searchParams.delete('x-sveltekit-trailing-slash');
	u.searchParams.sort();
	return u.toString();
}

export interface CacheLike {
	match(key: string | Request): Promise<Response | undefined>;
	put(key: string | Request, res: Response): Promise<void>;
}
export interface CachesLike {
	open(name: string): Promise<CacheLike>;
	delete(name: string): Promise<boolean>;
}

export interface SwDeps {
	caches: CachesLike;
	fetch: (req: Request) => Promise<Response>;
	origin: string;
	/** This build's cache name. */
	app: string;
	/** Paths of the built files (leading slash). */
	build: ReadonlySet<string>;
	/** Tell the open pages a page's saved copy was out of date (instant revisits). */
	notify?: (path: string) => Promise<void>;
}

export interface SwRequest {
	url: string;
	method: string;
	mode: string;
	headers?: Headers;
}

export interface Answer {
	respond?: Promise<Response>;
	/** Work to keep the worker alive for. */
	wait?: Promise<unknown>;
}

/** A saved copy, marked so the page can say it is not fresh (the search palette does). */
function offlineCopy(hit: Response): Response {
	const headers = new Headers(hit.headers);
	headers.set('x-cv-offline', '1');
	return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers });
}

async function cached(deps: SwDeps, name: string, key: string | Request) {
	return (await deps.caches.open(name)).match(key);
}

async function offlinePage(deps: SwDeps): Promise<Response> {
	const hit = await cached(deps, deps.app, deps.origin + OFFLINE_PAGE);
	return (
		hit ??
		new Response('<h1>You are offline</h1>', {
			status: 503,
			headers: { 'content-type': 'text/html; charset=utf-8' }
		})
	);
}

/**
 * Writes to the saved pages run one after another, behind the answer (2026-12-10): a page gets
 * its data the moment the network has it, and the copy for offline is written after. Saving used
 * to come first, and Cache Storage reads the whole body before it resolves, so on a phone every
 * tap on a saved page (My Sundays, the checklist) waited for the full response and
 * a disk write. Keeping the writes in one queue keeps their order: a sign-out's wipe can never be
 * overtaken by a late copy of the page before it, and a read of a saved copy waits for the queue
 * (`settled`) so it never sees a person the queue is about to empty out.
 */
const queues = new WeakMap<object, Promise<unknown>>();

function keep(deps: SwDeps, work: () => Promise<unknown>): Promise<unknown> {
	const next = (queues.get(deps.caches) ?? Promise.resolve()).then(work).catch(() => {});
	queues.set(deps.caches, next);
	return next;
}

const settled = (deps: SwDeps): Promise<unknown> => queues.get(deps.caches) ?? Promise.resolve();

/** Empty the saved pages when this response belongs to someone else, or to nobody. */
async function reconcile(deps: SwDeps, res: Response, saved: boolean): Promise<string | null> {
	const who = res.headers.get(OWNER_HEADER);
	const owner = await (await cached(deps, PAGES, deps.origin + OWNER_KEY))?.text();
	const someoneElse = !!who && !!owner && who !== owner;
	const nobody = !who && res.ok && saved;
	const shared = res.headers.get(SHARED_HEADER) === '1';
	if (someoneElse || nobody || shared) await deps.caches.delete(PAGES);
	return shared ? null : who;
}

/**
 * The network's answer. A navigation uses the browser's navigation preload when it made one
 * (the request already left while the worker woke up); a failed or missing preload falls back to
 * a plain fetch, so offline handling is the same either way.
 */
async function network(deps: SwDeps, req: Request, preload?: Promise<unknown>): Promise<Response> {
	const early = preload ? await preload.catch(() => undefined) : undefined;
	return early instanceof Response ? early : deps.fetch(req);
}

/**
 * Instant revisits for the few pages in isInstantSaved: a saved copy of the page's data is
 * answered at once (marked x-cv-stale so the page does not keep it) while the network's copy is
 * fetched, saved and, only if it differs, announced to the open pages, which reload that data in
 * place. Null when there is no copy (the usual network-first path then runs).
 */
async function staleThenFresh(
	deps: SwDeps,
	req: Request & SwRequest,
	url: URL
): Promise<{ respond: Response; wait: Promise<unknown> } | null> {
	const key = dataKey(url);
	// Safe to answer before knowing who is asking: PAGES holds one person's copies at most, and
	// every way of changing person (sign in or out, a response with another x-cv-who or none)
	// empties it first (answer() and reconcile(), through the queue we wait for here). The
	// refresh below re-checks the mark.
	await settled(deps);
	const hit = await cached(deps, PAGES, deps.origin + key);
	if (!hit) return null;
	const stale = await hit.text();
	const headers = new Headers(hit.headers);
	headers.set(STALE_HEADER, '1');
	const wait = (async () => {
		try {
			const fresh = new Headers(req.headers);
			fresh.set(FRESH_HEADER, '1');
			const res = await deps.fetch(new Request(req.url, { headers: fresh }));
			let changed = false;
			await keep(deps, async () => {
				const who = await reconcile(deps, res, true);
				if (!who || !res.ok || res.redirected) return;
				const body = await res.clone().text();
				const cache = await deps.caches.open(PAGES);
				await cache.put(deps.origin + OWNER_KEY, new Response(who));
				await cache.put(deps.origin + key, res.clone());
				changed = body !== stale;
			});
			if (changed) await deps.notify?.(dataPagePath(url.pathname));
		} catch {
			// Offline: the copy shown stands.
		}
	})();
	return { respond: new Response(stale, { status: hit.status, headers }), wait };
}

/** Marks a saved page answered first on opening the app (hooks.client.ts checks it at once). */
export const STALE_META = '<meta name="cv-stale" content="1">';

/** Every built file a saved page loads is in this worker's build: the copy came from the build
 *  that is running, so its code and its data match. False when it names none. */
export function builtBy(html: string, build: ReadonlySet<string>): boolean {
	const refs = html.match(/_app\/immutable\/[^"'\s)?#]+/g);
	return !!refs?.length && refs.every((r) => build.has(`/${r}`));
}

/**
 * Opening the app on a saved page (2026-12-10): the person's own saved copy of the page is
 * answered at once, stamped with STALE_META, and the network's copy is fetched and saved behind
 * it for next time. The page reloads its data in place at once, and a write sent before that
 * lands waits for it (hooks.client.ts). Only a copy built by the running build (`builtBy`); null otherwise, and the
 * usual network-first path runs. PAGES only ever holds one person's pages and never on a shared
 * computer (reconcile), and every sign-in or sign-out empties it first.
 */
async function savedFirst(
	deps: SwDeps,
	req: Request & SwRequest,
	url: URL,
	preload?: Promise<unknown>
): Promise<{ respond: Response; wait: Promise<unknown> } | null> {
	await settled(deps);
	const hit = await cached(deps, PAGES, pageKey(url));
	if (!hit?.ok) return null;
	const html = await hit.text();
	if (!html.includes('<head>') || !builtBy(html, deps.build)) return null;
	const headers = new Headers(hit.headers);
	headers.set(STALE_HEADER, '1');
	headers.delete('content-length');
	const fresh = teamRequest(deps, req, url, preload);
	const wait = fresh.respond.then(
		() => fresh.wait,
		() => fresh.wait
	);
	return {
		respond: new Response(html.replace('<head>', `<head>${STALE_META}`), {
			status: hit.status,
			headers
		}),
		wait
	};
}

/**
 * A signed-in page or its data: network first, the person's own saved copy offline. The answer
 * goes back as soon as the network gives it; the owner check and the offline copy are written
 * behind it through the queue (`keep`), and `wait` keeps the worker alive until they are done.
 */
function teamRequest(
	deps: SwDeps,
	req: Request & SwRequest,
	url: URL,
	preload?: Promise<unknown>
): Answer & { respond: Promise<Response> } {
	const saved = isSavedUrl(url);
	const key = pageKey(url);
	let behind: Promise<unknown> = Promise.resolve();
	const respond = (async () => {
		let res: Response;
		try {
			res = await network(deps, req, req.mode === 'navigate' ? preload : undefined);
		} catch (e) {
			if (saved) await settled(deps);
			const hit = saved ? await cached(deps, PAGES, key) : undefined;
			if (hit) return offlineCopy(hit);
			if (req.mode === 'navigate') return offlinePage(deps);
			throw e;
		}
		if (res.status >= 500 && pagePath(url.pathname) === NEXT_SUNDAY) {
			await settled(deps);
			const hit = await cached(deps, PAGES, key);
			if (hit) return offlineCopy(hit);
		}
		// Keep only real pages, not a redirect to sign-in or an error. The copies are taken now,
		// before the page starts reading the body.
		const keepIt = saved && res.ok && !res.redirected;
		const page = keepIt ? res.clone() : null;
		// The same data under its exact address for instant revisits (it keeps SvelteKit's
		// invalidated pattern, which decides what the response leaves out).
		const data = keepIt && url.pathname.endsWith(DATA) ? res.clone() : null;
		behind = keep(deps, async () => {
			const who = await reconcile(deps, res, saved);
			if (!who || !page) return;
			const cache = await deps.caches.open(PAGES);
			await cache.put(deps.origin + OWNER_KEY, new Response(who));
			await cache.put(key, page);
			if (data) await cache.put(deps.origin + dataKey(url), data);
		});
		return res;
	})();
	return {
		respond,
		wait: respond.then(
			() => behind,
			() => behind
		)
	};
}

async function cacheFirst(deps: SwDeps, name: string, req: Request): Promise<Response> {
	const cache = await deps.caches.open(name);
	const hit = await cache.match(req);
	if (hit) return hit;
	const res = await deps.fetch(req);
	if (name === FONTS && (res.ok || res.type === 'opaque')) await cache.put(req, res.clone());
	// A build's files are all stored when it installs, so a missing one means the store was lost: keep
	// it as it comes by. A full disk must not stop the page.
	if (name === deps.app && res.status === 200) cache.put(req, res.clone()).catch(() => {});
	return res;
}

/**
 * What to do with one request. An empty answer = the worker is not involved at all.
 * `preload` is the fetch event's `preloadResponse` (navigation preload, enabled on activate):
 * used only for navigations that the worker answers.
 */
export function answer(deps: SwDeps, req: Request & SwRequest, preload?: Promise<unknown>): Answer {
	const url = new URL(req.url);
	if (url.origin !== deps.origin) {
		return req.method === 'GET' && FONT_HOSTS.includes(url.hostname)
			? { respond: cacheFirst(deps, FONTS, req) }
			: {};
	}
	if (isAuthChange(url.pathname)) {
		// Through the queue, so no copy written behind an earlier answer lands after the wipe.
		const wipe = keep(deps, () => deps.caches.delete(PAGES));
		// Offline on the sign-in page: say so rather than show the browser's error.
		return req.method === 'GET' && req.mode === 'navigate'
			? {
					respond: wipe.then(() => network(deps, req, preload).catch(() => offlinePage(deps))),
					wait: wipe
				}
			: { wait: wipe };
	}
	if (req.method !== 'GET') return {};
	if (deps.build.has(url.pathname) || BRAND_FILES.includes(url.pathname))
		return { respond: cacheFirst(deps, deps.app, req) };
	// Pages, their data and the search list. Pictures, files, calendars and the /api routes
	// are left to the browser (guide pictures are under /wiki, so a saved guide keeps them).
	if (req.mode === 'navigate' || url.pathname.endsWith(DATA) || isSavedUrl(url)) {
		// A saved page's data: the saved copy now, a refresh behind it. The page's own refresh
		// asks with FRESH_HEADER and goes the normal network-first way.
		if (
			url.pathname.endsWith(DATA) &&
			isInstantSaved(dataPagePath(url.pathname)) &&
			!req.headers?.has(FRESH_HEADER)
		) {
			const first = staleThenFresh(deps, req, url).then(
				(s) => s ?? teamRequest(deps, req, url, preload)
			);
			return { respond: first.then((s) => s.respond), wait: first.then((s) => s.wait) };
		}
		// Opening the app on a saved page: the saved screen now, the network's copy behind it.
		if (req.mode === 'navigate' && isSavedUrl(url) && !req.headers?.has(FRESH_HEADER)) {
			const first = savedFirst(deps, req, url, preload).then(
				(s) => s ?? teamRequest(deps, req, url, preload)
			);
			return { respond: first.then((s) => s.respond), wait: first.then((s) => s.wait) };
		}
		return teamRequest(deps, req, url, preload);
	}
	return {};
}
