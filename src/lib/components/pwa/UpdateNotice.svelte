<script lang="ts">
	// "New version ready". A new service worker waits (it never takes over by itself); Reload
	// tells it to, and the page reloads once it has. Also looks again whenever the app comes
	// back to the front, because an installed app can stay open for days.
	// A page that is already the new version (a refresh after a deploy fetches the page from
	// the network) has nothing to reload: its waiting worker is switched in quietly, no notice.
	//
	// Public pages (the `(public)` group) never show the notice: a visitor installed nothing and
	// the toast sat over the hero button and the Dock. There a waiting worker is taken quietly on
	// the next click to another page: the click is held, the worker is told to take over, and the
	// page it was going to loads in full on the new version. In-page jumps (the Dock's #anchors)
	// and Back are left alone, so nothing ever swaps mid-read.
	//
	// Signed-in pages take a new build by themselves too (2026-12-06, src/lib/app-update.ts): at
	// once when the app has just been opened or brought to the front and nothing has been touched,
	// otherwise on the next press on a link. The notice stays for someone who sits on one page,
	// and for the booth offline, where nothing happens until they ask.
	import { onMount } from 'svelte';
	import { beforeNavigate } from '$app/navigation';
	import { version } from '$app/env';
	import { page } from '$app/state';
	import Icon from '../Icon.svelte';
	import Button from '../ui/Button.svelte';
	import { isPublicRoute } from '../site/helpers.js';
	import { rise } from '#lib/motion.js';
	import { pageBusy, updateStep } from '#lib/app-update.js';

	let waiting = $state<ServiceWorker | null>(null);
	let reloading = $state(false);
	/** Where a quiet public update is taking the visitor, once the new worker is in charge. */
	let goingTo: string | null = null;
	const quiet = $derived(isPublicRoute(page.route.id));
	const go = () => (goingTo ? location.assign(goingTo) : location.reload());
	/** No press or key since the page loaded or last came back to the front. */
	let untouched = true;
	const step = () => updateStep({ online: navigator.onLine, untouched, busy: pageBusy(document) });
	/** One reload by itself a minute at most, so a build that will not settle can never loop. */
	const AUTO_KEY = 'cv-auto-update';
	function auto() {
		if (quiet || !waiting || reloading) return;
		try {
			if (Date.now() - Number(sessionStorage.getItem(AUTO_KEY) ?? 0) < 60_000) return;
			if (step() === 'now') {
				sessionStorage.setItem(AUTO_KEY, String(Date.now()));
				reload();
				setTimeout(go, 2500);
			}
		} catch {
			// No session storage: leave it to the next link and the notice.
		}
	}

	function reload() {
		reloading = true;
		// Another tab may have switched the new worker in already: then only the page is old.
		if (!waiting || waiting.state === 'activated' || waiting.state === 'redundant') {
			go();
			return;
		}
		waiting.postMessage({ type: 'skip-waiting' });
	}

	beforeNavigate((nav) => {
		if (!waiting || reloading || nav.willUnload) return;
		if (step() === 'wait') return;
		if (nav.type !== 'link' && nav.type !== 'goto') return;
		const to = nav.to?.url;
		if (!to || to.origin !== location.origin || to.pathname === location.pathname) return;
		nav.cancel();
		goingTo = to.href;
		reload();
		// If the worker never says it has taken over, go anyway: the page is still right.
		setTimeout(go, 2500);
	});

	/** The worker's build version, or null if it does not say (workers from before this). */
	function versionOf(w: ServiceWorker): Promise<string | null> {
		return new Promise((done) => {
			const ch = new MessageChannel();
			const t = setTimeout(() => done(null), 1500);
			ch.port1.onmessage = (e) => {
				clearTimeout(t);
				done(typeof e.data === 'string' ? e.data : null);
			};
			try {
				w.postMessage({ type: 'version' }, [ch.port2]);
			} catch {
				clearTimeout(t);
				done(null);
			}
		});
	}

	onMount(() => {
		if (!('serviceWorker' in navigator)) return;
		const sw = navigator.serviceWorker;
		let reg: ServiceWorkerRegistration | undefined;

		// A worker is ready to take over: switch it in quietly when this page is already its
		// version, otherwise offer Reload.
		const offer = async (w: ServiceWorker) => {
			if ((await versionOf(w)) === version) w.postMessage({ type: 'skip-waiting' });
			else {
				waiting = w;
				auto();
			}
		};
		const watch = (r: ServiceWorkerRegistration) => {
			reg = r;
			// Only an update counts: the first worker on a device has nothing to replace.
			if (r.waiting && sw.controller) void offer(r.waiting);
			r.addEventListener('updatefound', () => {
				const next = r.installing;
				next?.addEventListener('statechange', () => {
					if (next.state === 'installed' && sw.controller) void offer(next);
				});
			});
		};
		const changed = async () => {
			// Only the tab that asked reloads itself; the others keep their notice.
			if (reloading) return go();
			// Another tab switched a new worker in: an older page here still needs its Reload.
			const now = sw.controller;
			if (!waiting && now && (await versionOf(now)) !== version) {
				waiting = now;
				auto();
			}
		};
		const front = () => {
			if (document.visibilityState !== 'visible') return;
			// Back at the front and not yet touched: a build that was waiting is taken now.
			untouched = true;
			auto();
			void reg?.update().catch(() => {});
		};
		const touch = () => (untouched = false);
		// The registration is made by SvelteKit; `ready` resolves once there is an active worker.
		void sw.ready.then(watch).catch(() => {});
		sw.addEventListener('controllerchange', changed);
		document.addEventListener('visibilitychange', front);
		document.addEventListener('pointerdown', touch, { passive: true });
		document.addEventListener('keydown', touch);
		return () => {
			document.removeEventListener('pointerdown', touch);
			document.removeEventListener('keydown', touch);
			sw.removeEventListener('controllerchange', changed);
			document.removeEventListener('visibilitychange', front);
		};
	});
</script>

<div class="slot" role="status">
	{#if waiting && !quiet}
		<div class="note" in:rise>
			<span class="what"><Icon name="info" size={20} /> New version ready</span>
			<Button size="sm" busy={reloading} onclick={reload}>Reload</Button>
		</div>
	{/if}
</div>

<style>
	.slot {
		position: fixed;
		z-index: var(--z-toast);
		left: 0;
		right: 0;
		/* Above the phone tab bar. */
		bottom: calc(84px + env(safe-area-inset-bottom, 0px)); /* raw-ok: clears the phone tab bar */
		display: flex;
		justify-content: center;
		padding: 0 var(--s-3);
		pointer-events: none;
	}
	@media (min-width: 1024px) {
		.slot {
			bottom: var(--s-4);
		}
	}
	.note {
		pointer-events: auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		width: min(100%, 22rem);
		padding: var(--s-2) var(--s-2) var(--s-2) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf);
		color: var(--ink);
		box-shadow: var(--ring), var(--e-3);
	}
	.what {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: var(--w-semi);
	}
	.what :global(svg) {
		color: var(--acc);
	}
</style>
