<script lang="ts">
	// "New version ready". A new service worker waits (it never takes over by itself); Reload
	// tells it to, and the page reloads once it has. Also looks again whenever the app comes
	// back to the front, because an installed app can stay open for days.
	import { onMount } from 'svelte';
	import Icon from '../Icon.svelte';
	import { Button } from '../ui/index.js';
	import { rise } from '#lib/motion.js';

	let waiting = $state<ServiceWorker | null>(null);
	let reloading = $state(false);

	function reload() {
		reloading = true;
		waiting?.postMessage({ type: 'skip-waiting' });
	}

	onMount(() => {
		if (!('serviceWorker' in navigator)) return;
		const sw = navigator.serviceWorker;
		let reg: ServiceWorkerRegistration | undefined;

		const watch = (r: ServiceWorkerRegistration) => {
			reg = r;
			// Only an update counts: the first worker on a device has nothing to replace.
			if (r.waiting && sw.controller) waiting = r.waiting;
			r.addEventListener('updatefound', () => {
				const next = r.installing;
				next?.addEventListener('statechange', () => {
					if (next.state === 'installed' && sw.controller) waiting = next;
				});
			});
		};
		const changed = () => {
			// Only the tab that asked reloads itself; the others keep their notice.
			if (reloading) location.reload();
		};
		const front = () => {
			if (document.visibilityState === 'visible') void reg?.update().catch(() => {});
		};
		// The registration is made by SvelteKit; `ready` resolves once there is an active worker.
		void sw.ready.then(watch).catch(() => {});
		sw.addEventListener('controllerchange', changed);
		document.addEventListener('visibilitychange', front);
		return () => {
			sw.removeEventListener('controllerchange', changed);
			document.removeEventListener('visibilitychange', front);
		};
	});
</script>

<div class="slot" role="status">
	{#if waiting}
		<div class="note" in:rise>
			<span class="what"><Icon name="info" size={20} /> New version ready</span>
			<Button size="sm" busy={reloading} onclick={reload}>Reload</Button>
		</div>
	{/if}
</div>

<style>
	.slot {
		position: fixed;
		z-index: 60;
		left: 0;
		right: 0;
		/* Above the phone tab bar. */
		bottom: calc(84px + env(safe-area-inset-bottom, 0px));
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
		border-radius: var(--r-md);
		background: var(--sf);
		color: var(--ink);
		box-shadow:
			inset 0 0 0 1px var(--ln),
			var(--e-3);
	}
	.what {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-weight: 600;
	}
	.what :global(svg) {
		color: var(--acc);
	}
</style>
