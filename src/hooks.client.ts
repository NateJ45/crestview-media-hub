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
import { version } from '$app/env';
import { navigating } from '$app/state';
import { reloadPage } from '#lib/reload.js';
import { createInstantFetch, keepsNoBackCopy, viewerMark } from '#lib/instant.js';
import { deserialize } from '$app/forms';
import { loadOutbox, saveOutbox, sendOutbox } from '#lib/forms/outbox.js';
import { toast } from '#lib/toast.svelte.js';
import { limitWrites } from '#lib/time-limit.js';
import { browserCopyStore } from '#lib/instant-store.js';
import { keepViewOnSubmit } from '#lib/forms/keep-view.js';
import { plainPost, plainPosts } from '#lib/forms/plain-posts.js';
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
	// Page copies outlive the tab (instant-store.ts): a phone that dropped the app from memory
	// still draws its first taps at once, once a response confirms it is the same person.
	const kept = browserCopyStore(version);
	const instant = createInstantFetch({
		kept,
		fetch: limitWrites(nativeFetch, location.origin),
		now: () => Date.now(),
		origin: location.origin,
		onFresh: (path) => refresh(path),
		onClear: () => warmSoon(WARM_AGAIN_MS)
	});

	// Presses are never held (2026-12-11; a copy's controls used to wait for the check behind it):
	// a copy of a page people act on works at once, and a write sent before its check lands waits
	// for that check in instant.ts (WRITE_WAIT_MS). A changed copy reloads in place, but never under
	// someone's fingers: while a field in the page has focus, the reload waits until it is left.
	const EDITABLE = 'input, textarea, select, [contenteditable]';
	function typingIn(): Element | null {
		const el = document.activeElement;
		if (!(el instanceof HTMLElement) || !el.closest('#main') || !el.matches(EDITABLE)) return null;
		return el;
	}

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

	/** The first service date the page itself links to ("You are next on", the next date of the list):
	 *  the page people press most and the heaviest to build (2026-12-19). As the link is written, its
	 *  view with it, because that is the address the press asks for. */
	const DATE_LINK = /^\/my\/schedule\/\d{4}-\d{2}-\d{2}(\?[^#]*)?$/;
	function nextDateLink(): string[] {
		for (const a of document.querySelectorAll<HTMLAnchorElement>(
			'#main a[href^="/my/schedule/"]'
		)) {
			const path = a.getAttribute('href') ?? '';
			if (DATE_LINK.test(path) && path.split('?')[0] !== location.pathname) return [path];
		}
		return [];
	}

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
		return [...homes, ...nextDateLink(), ...rest].slice(0, WARM_MAX);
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
			const field = typingIn();
			if (field) {
				field.addEventListener('blur', () => refresh(path), { once: true });
				return;
			}
			instant.beginRefresh(path);
			// A write sent while the page reloads waits for it, as it does for a check.
			instant.track(invalidateAll());
		} else if (tries < 20) {
			setTimeout(() => refresh(path, tries + 1), 150);
		} else {
			// Never shown (a preload or a warm): SvelteKit may still hold that preload's answer
			// for a later press. Drop it (an invalidation that re-runs nothing): the press then
			// draws from the copy, which the check has already brought up to date.
			void invalidate(() => false, true);
		}
	}

	// Opening the app on a saved page (sw/cache.ts `savedFirst`): the screen came from the
	// worker's saved copy. Reload its data in place as soon as the app has started; a write sent
	// before that reload lands waits for it.
	const stale = document.querySelector('meta[name="cv-stale"]');
	if (stale) {
		const path = location.pathname;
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

	// A plain form whose post gets no answer keeps its page and what was typed (plain-posts.ts).
	const plain = plainPosts(instant.fetch, (message) => {
		// Most forms show a refusal themselves; the toast is for those that do not.
		setTimeout(() => {
			if (!document.body.textContent?.includes(message)) toast.show({ message, tone: 'error' });
		}, 400);
	});
	document.addEventListener(
		'submit',
		(e) => {
			const url = plainPost(e.target as HTMLFormElement, e.submitter);
			if (url) plain.expect(url);
		},
		true
	);
	window.fetch = plain.fetch;
	// The rota room says the rota changed (LiveRota, src/lib/live.svelte.ts): the page on screen
	// reloads itself; the copies of other pages that read the rota are brought up to date quietly.
	window.addEventListener('cv:changed', (event) => {
		const dep = (event as CustomEvent<string>).detail;
		if (typeof dep !== 'string') return;
		const here = location.pathname === '/' ? '' : location.pathname;
		void instant.refreshCopies(dep, `${here}/__data.json${location.search}`);
	});
	void kept?.load().then((copies) => instant.restore(copies));

	// Ticks saved on the phone while there was no signal (forms/outbox.ts): sent when the
	// connection comes back, when the app is shown again, and soon after it opens, in order,
	// once each, and only for the person who made them.
	let sending = false;
	async function sendKept() {
		if (sending || !navigator.onLine) return;
		const waiting = loadOutbox(localStorage);
		if (!waiting.length) return;
		sending = true;
		try {
			const { left, sent, refused } = await sendOutbox(waiting, {
				viewer: viewerMark,
				post: async (p) => {
					const body = new FormData();
					for (const [k, v] of p.fields) body.append(k, v);
					try {
						const res = await window.fetch(p.action, {
							method: 'POST',
							body,
							headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
						});
						const result = deserialize(await res.text());
						if (result.type === 'success' || result.type === 'redirect') return { result: 'sent' };
						if (result.type === 'error' && !result.status) return { result: 'offline' };
						const m = result.type === 'failure' ? result.data?.message : undefined;
						return { result: 'refused', words: typeof m === 'string' ? m : undefined };
					} catch {
						return { result: 'offline' };
					}
				}
			});
			// Another person's parcels are gone either way; what could not go waits.
			if (viewerMark()) saveOutbox(localStorage, left);
			if (sent) {
				toast.show({ message: 'Sent what was saved on this phone.', tone: 'ok' });
				await reloadPage();
			}
			if (refused.length)
				toast.show({
					message:
						refused.find(Boolean) ??
						'A change saved on this phone could not be made. Please check it again.',
					tone: 'error'
				});
		} finally {
			sending = false;
		}
	}
	window.addEventListener('online', () => void sendKept());
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') void sendKept();
	});
	setTimeout(() => void sendKept(), 3000);
	navigator.serviceWorker?.addEventListener('message', (event) => {
		const d = event.data as { type?: string; path?: string } | null;
		if (d?.type === 'cv-fresh' && typeof d.path === 'string') refresh(d.path);
	});
}
