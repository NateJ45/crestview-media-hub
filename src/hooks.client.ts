// Instant taps (src/lib/instant.ts): the tab shows the last data of any page it has loaded at
// once and checks it behind the scenes. A saved copy from the service worker (it says so with
// x-cv-stale) is handled the same way: it shows first, then a refresh replaces it.
//
// Warm ahead (2026-12-05, widened 2026-12-10): in a quiet moment the places this person's menu
// links to are got ready, code and data, so the first press on one draws from a copy. One at a
// time, never while a press is being answered, never a page whose load records the visit, a
// live run, a quiz or exam, and never on Save-Data. docs/PERFORMANCE.md "Warm ahead" and
// "Instant taps, 2026-12-10".
import { invalidate, invalidateAll, preloadData } from '$app/navigation';
import { navigating } from '$app/state';
import { createInstantFetch, keepsNoBackCopy } from '#lib/instant.js';
import { keepViewOnSubmit } from '#lib/forms/keep-view.js';
import { oldAddressMove } from '#lib/old-address.js';
import { RECORDS_ON_OPEN, preloadData as preloadDataFor } from '#lib/nav-pending.js';

if (typeof window !== 'undefined') {
	// A cached public page served on the old address moves to the new one (src/lib/old-address.ts).
	const moveTo = oldAddressMove(
		new URL(location.href),
		document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href
	);
	if (moveTo) location.replace(moveTo);

	keepViewOnSubmit();

	const nativeFetch = window.fetch.bind(window);
	const instant = createInstantFetch({
		fetch: nativeFetch,
		now: () => Date.now(),
		origin: location.origin,
		onFresh: (path) => refresh(path),
		onClear: () => warmSoon(WARM_AGAIN_MS),
		onHeld: (path) => holdPresses(path),
		// Changed: refresh() reloads the data in place and lets go once it is drawn.
		onChecked: (path, changed) => {
			if (!changed) letGo(path);
		}
	});

	// While a copy of a page people act on is on screen, its controls wait for the check behind
	// it (well under a second): a press is not taken and typing waits, so nobody acts on an old
	// copy and a refresh never re-seeds a field under someone's fingers. Links and the frame
	// (sidebar, phone bar, the rail) stay live. The hold belongs to a page: a copy answered for a
	// preload holds nothing until that page is shown. Never longer than HOLD_MAX_MS.
	const HOLD_MAX_MS = 6000;
	const checking = new Map<string, number>();
	const CONTROL =
		'button, input, select, textarea, label, summary, [contenteditable], [role="button"], [role="switch"], [role="checkbox"], [role="radio"], [role="menuitem"], [role="slider"]';
	function heldHere(): boolean {
		const until = checking.get(location.pathname);
		return until !== undefined && Date.now() < until;
	}
	/** Show the hold (a progress cursor, aria-busy) for the page on screen, and only it. */
	function syncHold() {
		const on = heldHere();
		document.documentElement.toggleAttribute('data-checking', on);
		const main = document.getElementById('main');
		if (on) main?.setAttribute('aria-busy', 'true');
		else main?.removeAttribute('aria-busy');
	}
	function inHeldPage(target: EventTarget | null): boolean {
		if (!heldHere()) return false;
		if (!(target instanceof Element) || !target.closest('#main')) return false;
		return !target.closest('a[href]') && !!target.closest(CONTROL);
	}
	function holdPresses(path: string) {
		checking.set(path, Date.now() + HOLD_MAX_MS);
		syncHold();
		setTimeout(syncHold, HOLD_MAX_MS + 20);
	}
	function letGo(path: string) {
		checking.delete(path);
		syncHold();
	}
	// The page on screen changes with the address: SvelteKit moves it with pushState and
	// replaceState, the browser with popstate.
	for (const method of ['pushState', 'replaceState'] as const) {
		const original = history[method].bind(history);
		history[method] = (...args: Parameters<History['pushState']>) => {
			original(...args);
			syncHold();
		};
	}
	window.addEventListener('popstate', syncHold);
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

	/** Signed-in places whose copy is worth getting ready. */
	const SIGNED_IN = /^\/(my|admin|worship|worship-team|wiki)(\/|$)/;
	const saveData = () =>
		!!(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

	// The page the app opened on came in the HTML, so the tab holds no data copy of it. Keep one,
	// once, in a quiet moment: never a page whose load records the visit, never on Save-Data.
	const SEED_MS = 2500;
	function seedLanding() {
		const path = location.pathname;
		if (saveData() || !SIGNED_IN.test(path)) return;
		if (location.search || preloadDataFor(path) === 'off') return;
		if (navigating.to) return void setTimeout(seedLanding, SEED_MS);
		void instant.seed(path);
	}
	if (document.readyState === 'complete') setTimeout(seedLanding, SEED_MS);
	else window.addEventListener('load', () => setTimeout(seedLanding, SEED_MS), { once: true });

	const WARM_LEAD_MS = 1500;
	const WARM_AGAIN_MS = 2500;
	const WARM_GAP_MS = 350;
	/** At most this many places per round, the menu's own order (the first are the likeliest). */
	const WARM_MAX = 10;
	const WORKSPACE_HOMES = ['/my', '/admin', '/worship', '/worship-team'];
	/** Copies last ten minutes (TTL_MS): while the tab is in use, and on coming back to it after
	 *  this long, the places are got ready again. */
	const WARM_STALE_MS = 8 * 60_000;
	let warmTimer: ReturnType<typeof setTimeout> | undefined;
	let warmedAt = 0;

	/** The places this person's frame (sidebar, phone bar, More) links to, the page they are on
	 *  left out. Plain addresses only: a link with a query is one record, not a place. */
	function warmTargets(): string[] {
		const seen = new Set<string>();
		for (const a of document.querySelectorAll<HTMLAnchorElement>('nav a[href^="/"]')) {
			const path = a.getAttribute('href') ?? '';
			if (path.includes('?') || path.includes('#') || path === location.pathname) continue;
			if (!SIGNED_IN.test(path) || keepsNoBackCopy(path)) continue;
			if (RECORDS_ON_OPEN.includes(path) || preloadDataFor(path) === 'off') continue;
			seen.add(path);
		}
		// The other workspace's home first (crossing from Leaders to My Sundays and back asks for
		// that frame too, so its copy is the one a menu round is least likely to hold already).
		const homes = [...seen].filter((p) => WORKSPACE_HOMES.includes(p));
		const rest = [...seen].filter((p) => !WORKSPACE_HOMES.includes(p));
		return [...homes, ...rest].slice(0, WARM_MAX);
	}

	async function warm() {
		if (saveData() || document.visibilityState !== 'visible') return;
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
		warmSoon(WARM_STALE_MS);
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
			void invalidateAll().finally(() => letGo(path));
		} else if (tries < 20) {
			setTimeout(() => refresh(path, tries + 1), 150);
		} else {
			// Never shown (a preload or a warm): SvelteKit may still hold that preload's answer
			// for a later press. Drop it (an invalidation that re-runs nothing): the press then
			// draws from the copy, which the check has already brought up to date.
			letGo(path);
			void invalidate(() => false, true);
		}
	}

	// Opening the app on a saved page (sw/cache.ts `savedFirst`): the screen came from the
	// worker's saved copy. Hold its presses, reload its data in place as soon as the app has
	// started, and let go once the fresh data is drawn.
	const stale = document.querySelector('meta[name="cv-stale"]');
	if (stale) {
		const path = location.pathname;
		holdPresses(path);
		// Only once SvelteKit has started (the root layout says so with `cv:started`): an
		// invalidateAll before that does nothing, and the old screen would stay.
		window.addEventListener(
			'cv:started',
			() =>
				setTimeout(() => {
					stale.remove();
					refresh(path);
				}, 0),
			{ once: true }
		);
	}

	window.fetch = instant.fetch;
	navigator.serviceWorker?.addEventListener('message', (event) => {
		const d = event.data as { type?: string; path?: string } | null;
		if (d?.type === 'cv-fresh' && typeof d.path === 'string') refresh(d.path);
	});
}
