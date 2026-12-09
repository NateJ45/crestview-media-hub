// The app's service worker: offline for booth Sundays, an offline page, quiet updates and
// push. What may be stored, and for whom, is decided in src/lib/sw/cache.ts (tested there).
// An update waits until a page asks for it (UpdateNotice.svelte: the Reload button, or by
// itself when nothing would be lost, src/lib/app-update.ts), unless the page is already the
// new version (after a refresh): then it is switched in quietly, with no reload.
// docs/REFERENCE.md "Install and push".
import { self } from '$app/service-worker';
import { immutable } from '$app/manifest';
import { version } from '$app/env';
import {
	answer,
	APP_PREFIX,
	BRAND_FILES,
	OFFLINE_PAGE,
	OLD_CACHES,
	type SwDeps
} from '#lib/sw/cache.js';
import { noteFrom, safePath, windowsFirst } from '#lib/sw/push.js';

const APP = `${APP_PREFIX}${version}`;
const BUILD = new Set(immutable.map((f) => (f.path.startsWith('/') ? f.path : `/${f.path}`)));

const deps: SwDeps = {
	caches,
	fetch: (req) => fetch(req),
	origin: self.location.origin,
	app: APP,
	build: BUILD,
	notify: async (path) => {
		const open = await self.clients.matchAll({ type: 'window' });
		for (const c of open) c.postMessage({ type: 'cv-fresh', path });
	}
};

self.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const cache = await caches.open(APP);
			await cache.addAll([...BUILD, ...BRAND_FILES]);
			// Re-made rather than added: the asset server may redirect a .html address, and a
			// redirected response cannot answer a navigation.
			const page = await fetch(OFFLINE_PAGE);
			if (!page.ok) throw new Error('no offline page');
			await cache.put(
				self.location.origin + OFFLINE_PAGE,
				new Response(await page.text(), {
					headers: { 'content-type': 'text/html; charset=utf-8' }
				})
			);
		})()
	);
	// No skipWaiting: the first worker starts at once anyway; an update waits to be asked.
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			const keys = await caches.keys();
			await Promise.all(
				keys
					.filter((k) => (k.startsWith(APP_PREFIX) && k !== APP) || OLD_CACHES.includes(k))
					.map((k) => caches.delete(k))
			);
			// Navigation preload: a page's request leaves while the worker is still waking up,
			// and answer() uses it (event.preloadResponse). Where the browser has none, nothing.
			await self.registration.navigationPreload?.enable().catch(() => {});
			await self.clients.claim();
		})()
	);
});

self.addEventListener('message', (event) => {
	if (event.data?.type === 'skip-waiting') void self.skipWaiting();
	// Which build this is, so a page that is already this version can switch it in quietly.
	if (event.data?.type === 'version') event.ports[0]?.postMessage(version);
});

self.addEventListener('fetch', (event) => {
	// preloadResponse is read only for navigations the worker answers (see answer()).
	const preload = event.request.mode === 'navigate' ? event.preloadResponse : undefined;
	const { respond, wait } = answer(deps, event.request, preload);
	if (wait) event.waitUntil(wait);
	if (respond) event.respondWith(respond);
});

// ---------- push ----------

self.addEventListener('push', (event) => {
	let data: unknown = null;
	try {
		data = event.data?.json();
	} catch {
		// Not ours or spoiled: the plain notice below (a push must always show something).
	}
	const { title, options } = noteFrom(data);
	event.waitUntil(
		// A browser that refuses an option still gets the words: a push must always show something.
		self.registration.showNotification(title, options).catch(() =>
			self.registration.showNotification(title, {
				body: options.body,
				tag: options.tag,
				icon: options.icon,
				data: options.data
			})
		)
	);
});

self.addEventListener('notificationclick', (event) => {
	event.notification.close();
	const { url, id } = (event.notification.data ?? {}) as { url?: unknown; id?: unknown };
	const target = new URL(safePath(url), self.location.origin).href;
	event.waitUntil(
		(async () => {
			if (typeof id === 'string' && id) {
				// For the coordinators' "opened" count. A signed-out device just is not counted.
				await fetch('/push/opened', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ id }),
					redirect: 'manual'
				}).catch(() => {});
			}
			const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
			for (const client of windowsFirst(open, target)) {
				try {
					await client.focus();
					if (client.url === target) return;
					if (await client.navigate(target)) return;
				} catch {
					// A tab this worker does not control cannot be steered: open another.
				}
			}
			await self.clients.openWindow(target);
		})()
	);
});

// The browser replaced the subscription: tell the hub about the new one.
self.addEventListener('pushsubscriptionchange', (event) => {
	const change = event as Event & {
		oldSubscription?: PushSubscription | null;
		waitUntil(p: Promise<unknown>): void;
	};
	const key = change.oldSubscription?.options.applicationServerKey;
	if (!key) return;
	change.waitUntil(
		(async () => {
			const sub = await self.registration.pushManager.subscribe({
				userVisibleOnly: true,
				applicationServerKey: key
			});
			await fetch('/push/subscribe', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(sub.toJSON()),
				redirect: 'manual'
			});
		})().catch(() => {})
	);
});
