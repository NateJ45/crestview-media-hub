<script lang="ts">
	// The Worship workspace frame (same shell as the team area). While a page is open it listens
	// for rota changes and re-runs the loads (depends('rota:data')), so a Sheet edit shows here
	// in seconds.
	import { onMount } from 'svelte';
	import AppShell from '#lib/components/AppShell.svelte';
	import { LiveRota } from '#lib/live.svelte.js';
	import { setLiveSocket } from '#lib/live-run-client.svelte.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// The address never changes while the app is open, so the first value is enough.
	// svelte-ignore state_referenced_locally
	const live = new LiveRota({ url: data.realtimeUrl });
	setLiveSocket(live);
	$effect(() => {
		live.version = data.version;
	});
	onMount(() => live.start());
</script>

<!-- Signed-in pages never go in search results. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<AppShell who={{ rota: data.rota, role: data.role, shared: data.shared }}>
	{@render children()}
</AppShell>
