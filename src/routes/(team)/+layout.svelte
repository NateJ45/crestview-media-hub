<script lang="ts">
	// The team area frame. While a page is open it listens for rota changes and re-runs the
	// loads (depends('rota:data')), so an edit in the Sheet shows here in seconds.
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import AppShell from '#lib/components/AppShell.svelte';
	import Moment from '#lib/components/game/Moment.svelte';
	import ThanksMoment from '#lib/components/thanks/ThanksMoment.svelte';
	import { LiveRota } from '#lib/live.svelte.js';
	import { setLiveSocket } from '#lib/live-run-client.svelte.js';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	// The address never changes while the app is open, so the first value is enough.
	// svelte-ignore state_referenced_locally
	const live = new LiveRota({ url: data.realtimeUrl });
	// Pages that follow a live run listen on the same socket.
	setLiveSocket(live);
	$effect(() => {
		live.version = data.version;
	});
	onMount(() => live.start());

	// A level or badge you have not been shown yet appears once, anywhere but the pages used in
	// the booth on Sunday morning (they stay uncluttered; it shows on the next page you open).
	const booth = $derived(
		page.url.pathname.startsWith('/my/this-sunday') || page.url.pathname.startsWith('/my/checklist')
	);
</script>

<!-- Signed-in pages never go in search results. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<AppShell who={{ rota: data.rota, role: data.role, shared: data.shared }}>
	{@render children()}
	{#if data.xpRail && !booth && (data.xpRail.moment.level || data.xpRail.moment.badges.length)}
		<Moment
			level={data.xpRail.moment.level}
			badges={data.xpRail.moment.badges}
			xp={data.xpRail.xp}
		/>
	{:else if data.newThanks.length && !booth}
		<ThanksMoment thanks={data.newThanks} />
	{/if}
</AppShell>
