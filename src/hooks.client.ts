// Instant revisits (src/lib/instant.ts): the tab shows the last data of a read page at once and
// swaps in the fresh data quietly. A saved copy from the service worker (it says so with
// x-cv-stale) is handled the same way: it shows first, then a refresh replaces it.
//
// Warm ahead (2026-12-05): in a quiet moment the frame's own read places (WARM_PATHS) are got
// ready, code and data, so the first press on one is as quick as a revisit. Only places the
// frame shows this person a link to, one at a time, never while a press is being answered, and
// never a page whose load records the visit. docs/PERFORMANCE.md "Warm ahead".
import { invalidateAll, preloadData } from '$app/navigation';
import { navigating } from '$app/state';
import { WARM_PATHS, createInstantFetch } from '#lib/instant.js';
import { keepViewOnSubmit } from '#lib/forms/keep-view.js';
import { oldAddressMove } from '#lib/old-address.js';
import { preloadData as preloadDataFor } from '#lib/nav-pending.js';

if (typeof window !== 'undefined') {
	// A cached public page served on the old address moves to the new one (src/lib/old-address.ts).
	const moveTo = oldAddressMove(
		new URL(location.href),
		document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href
	);
	if (moveTo) location.replace(moveTo);

	keepViewOnSubmit();

	// Back and Forward (2026-12-10, docs/PERFORMANCE.md "Back and Forward"): the visit's data
	// request comes within moments of the history change, for the address already shown. This
	// listener is added before SvelteKit's own, so it is set by the time the request leaves.
	const HISTORY_WINDOW_MS = 3000;
	let historyPath: string | null = null;
	let historyUntil = 0;
	window.addEventListener('popstate', () => {
		historyPath = location.pathname;
		historyUntil = Date.now() + HISTORY_WINDOW_MS;
	});

	const nativeFetch = window.fetch.bind(window);
	const instant = createInstantFetch({
		fetch: nativeFetch,
		now: () => Date.now(),
		origin: location.origin,
		onFresh: (path) => refresh(path),
		onClear: () => warmSoon(WARM_AGAIN_MS),
		isHistory: (path) => path === historyPath && Date.now() < historyUntil,
		onHeld: () => holdPresses(),
		// Changed: refresh() reloads the data in place and lets go once it is drawn.
		onChecked: (_path, changed) => {
			if (!changed) letGo();
		}
	});

	// While a Back copy of a page people act on is on screen, its controls wait for the fresh
	// data (well under a second): a press is not taken and typing waits, so nobody acts on an
	// old copy and a refresh never re-seeds a field under someone's fingers. Links and the frame
	// (sidebar, phone bar, the rail) stay live. Never longer than HOLD_MAX_MS.
	const HOLD_MAX_MS = 6000;
	let holdTimer: ReturnType<typeof setTimeout> | undefined;
	const CONTROL =
		'button, input, select, textarea, label, summary, [contenteditable], [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="slider"]';
	function inHeldPage(target: EventTarget | null): boolean {
		if (!document.documentElement.hasAttribute('data-checking')) return false;
		if (!(target instanceof Element) || !target.closest('#main')) return false;
		return !target.closest('a[href]') && !!target.closest(CONTROL);
	}
	function holdPresses() {
		document.documentElement.setAttribute('data-checking', '');
		document.getElementById('main')?.setAttribute('aria-busy', 'true');
		clearTimeout(holdTimer);
		holdTimer = setTimeout(letGo, HOLD_MAX_MS);
	}
	function letGo() {
		clearTimeout(holdTimer);
		document.documentElement.removeAttribute('data-checking');
		document.getElementById('main')?.removeAttribute('aria-busy');
	}
	const refuse = (event: Event) => {
		if (!inHeldPage(event.target)) return;
		event.preventDefault();
		event.stopImmediatePropagation();
	};
	for (const type of ['click', 'submit', 'beforeinput', 'pointerdown'])
		document.addEventListener(type, refuse, true);
	document.addEventListener(
		'keydown',
		(event) => {
			if (event.key === 'Enter' || event.key === ' ') refuse(event);
		},
		true
	);

	// The page the app opened on came in the HTML, so the tab holds no data copy of it for Back.
	// Keep one, once, in a quiet moment: signed-in areas only, never a page whose load records
	// the visit, never on Save-Data.
	const SEED_MS = 2500;
	function seedLanding() {
		const path = location.pathname;
		const conn = (navigator as { connection?: { saveData?: boolean } }).connection;
		if (conn?.saveData || !/^\/(my|admin|worship|worship-team)(\/|$)/.test(path)) return;
		if (location.search || preloadDataFor(path) === 'off') return;
		if (navigating.to) return void setTimeout(seedLanding, SEED_MS);
		void instant.seed(path);
	}
	if (document.readyState === 'complete') setTimeout(seedLanding, SEED_MS);
	else window.addEventListener('load', () => setTimeout(seedLanding, SEED_MS), { once: true });

	const WARM_LEAD_MS = 1500;
	const WARM_AGAIN_MS = 2500;
	const WARM_GAP_MS = 350;
	/** Copies last five minutes (TTL_MS): coming back to the tab after four gets them ready again. */
	const WARM_STALE_MS = 4 * 60_000;
	let warmTimer: ReturnType<typeof setTimeout> | undefined;
	let warmedAt = 0;

	/** The warm places this person's frame links to, the page they are on left out. */
	function warmTargets(): string[] {
		const seen = new Set<string>();
		for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')) {
			const path = a.getAttribute('href') ?? '';
			if (WARM_PATHS.includes(path) && path !== location.pathname) seen.add(path);
		}
		return [...seen];
	}

	async function warm() {
		const conn = (navigator as { connection?: { saveData?: boolean } }).connection;
		if (conn?.saveData || document.visibilityState !== 'visible') return;
		warmedAt = Date.now();
		for (const path of warmTargets()) {
			// A press comes first: stop, and start over once things are quiet again.
			if (navigating.to) return warmSoon(WARM_AGAIN_MS);
			try {
				// A place already held answers from its copy and is checked again behind it.
				await preloadData(path);
			} catch {
				// Offline, or a place this person cannot open after all: nothing to get ready.
			}
			await new Promise((r) => setTimeout(r, WARM_GAP_MS));
		}
	}

	function warmSoon(ms: number) {
		clearTimeout(warmTimer);
		warmTimer = setTimeout(() => void warm(), ms);
	}

	if (document.readyState === 'complete') warmSoon(WARM_LEAD_MS);
	else window.addEventListener('load', () => warmSoon(WARM_LEAD_MS), { once: true });
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible' && Date.now() - warmedAt > WARM_STALE_MS)
			warmSoon(WARM_LEAD_MS);
	});

	/** Wait for the visit to settle on that page (the data arrives before the URL changes), then
	 *  reload its data in place. Gives up quietly if the person has moved on. */
	function refresh(path: string, tries = 0) {
		if (location.pathname === path) {
			instant.beginRefresh(path);
			void invalidateAll().finally(letGo);
		} else if (tries < 20) {
			setTimeout(() => refresh(path, tries + 1), 150);
		} else {
			letGo();
		}
	}

	window.fetch = instant.fetch;
	navigator.serviceWorker?.addEventListener('message', (event) => {
		const d = event.data as { type?: string; path?: string } | null;
		if (d?.type === 'cv-fresh' && typeof d.path === 'string') refresh(d.path);
	});
}
