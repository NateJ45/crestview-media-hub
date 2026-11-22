// Keeps My checklist working with no signal (the booth often has none). Only these are
// touched; everything else goes straight to the network as if there were no worker:
//  - the app's built files (cache first, they never change under one name),
//  - team pages under /my and /wiki (the guides, their search list and pictures) and their
//    data (network first, the last good copy offline), and the hub search list /search.json.
// Signing in or out empties the saved team pages, so the next person never sees them.
import { self } from '$app/service-worker';
import { immutable } from '$app/manifest';
import { version } from '$app/env';

const APP = `cv-app-${version}`;
const PAGES = 'cv-team-pages';
const BUILD = new Set(immutable.map((f) => f.path));

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(APP)
			.then((c) => c.addAll([...BUILD]))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(
					keys.filter((k) => k.startsWith('cv-app-') && k !== APP).map((k) => caches.delete(k))
				)
			)
			.then(() => self.clients.claim())
	);
});

/** A saved copy, marked so the page can say it is not fresh (the search palette does). */
function offlineCopy(hit: Response): Response {
	const headers = new Headers(hit.headers);
	headers.set('x-cv-offline', '1');
	return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers });
}

/** One cache entry per page and its data, whatever SvelteKit adds to the query. */
function pageKey(url: URL): string {
	const u = new URL(url);
	u.searchParams.delete('x-sveltekit-invalidated');
	u.searchParams.delete('x-sveltekit-trailing-slash');
	u.searchParams.sort();
	return u.toString();
}

function isTeamPage(url: URL): boolean {
	// The guides: pages, their data, the search list and uploaded pictures, so a guide opened
	// once still opens in a booth with no signal.
	if (url.pathname === '/wiki' || url.pathname.startsWith('/wiki/')) return true;
	// The hub search list (Ctrl+K), so search still works with no signal.
	if (url.pathname === '/search.json') return true;
	return (
		url.pathname === '/my' ||
		(url.pathname.startsWith('/my/') &&
			!url.pathname.endsWith('.ics') &&
			!url.pathname.startsWith('/my/checklist/ticks'))
	);
}

self.addEventListener('fetch', (event) => {
	const req = event.request;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	if (url.pathname.startsWith('/sign-out') || url.pathname.startsWith('/sign-in')) {
		event.waitUntil(caches.delete(PAGES));
		return;
	}
	if (req.method !== 'GET') return;

	if (BUILD.has(url.pathname.slice(1)) || BUILD.has(url.pathname)) {
		event.respondWith(caches.match(req).then((hit) => hit ?? fetch(req)));
		return;
	}

	if (isTeamPage(url)) {
		event.respondWith(
			(async () => {
				const key = pageKey(url);
				try {
					const res = await fetch(req);
					// Keep only real pages, not a redirect to sign-in or an error.
					if (res.ok && !res.redirected) {
						const cache = await caches.open(PAGES);
						await cache.put(key, res.clone());
					}
					return res;
				} catch (e) {
					const hit = await caches.match(key);
					if (hit) return hit;
					throw e;
				}
			})()
		);
	}
});
