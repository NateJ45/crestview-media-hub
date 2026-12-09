<script lang="ts">
	// Keeps the next Sunday on a leader's phone without them having to open it: in a quiet
	// moment after the app opens (and again after an hour away) it fetches the page and its
	// data, which the service worker saves under its own rules (src/lib/sw/cache.ts: one person,
	// never on a shared computer). Draws nothing. docs/REFERENCE.md "Next Sunday offline".
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { can } from '#lib/capabilities.js';

	const AGAIN_MS = 60 * 60_000;
	const leader = $derived(
		can(page.data.myRoles ?? [], 'rota.read') && can(page.data.myRoles ?? [], 'team.enter')
	);
	let keptAt = 0;

	async function keep() {
		if (!leader || !navigator.serviceWorker?.controller) return;
		if (!navigator.onLine || Date.now() - keptAt < AGAIN_MS) return;
		keptAt = Date.now();
		try {
			await fetch('/my/next-sunday');
			await fetch('/my/next-sunday/__data.json');
		} catch {
			keptAt = 0;
		}
	}

	onMount(() => {
		const soon = () => setTimeout(() => void keep(), 3000);
		const timer = soon();
		const seen = () => {
			if (document.visibilityState === 'visible') void keep();
		};
		document.addEventListener('visibilitychange', seen);
		// The first visit: the worker takes over a moment after the page loads.
		navigator.serviceWorker?.addEventListener('controllerchange', soon);
		return () => {
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', seen);
			navigator.serviceWorker?.removeEventListener('controllerchange', soon);
		};
	});
</script>
