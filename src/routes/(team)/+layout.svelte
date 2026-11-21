<script lang="ts">
	// The team area frame. While a page is open it listens for rota changes and re-runs the
	// loads (depends('rota:data')), so an edit in the Sheet shows here in seconds.
	import { onMount } from 'svelte';
	import AppShell from '#lib/components/AppShell.svelte';
	import { LiveRota } from '#lib/live.svelte.js';
	import type { LayoutProps } from './$types';
	import './team.css';

	let { data, children }: LayoutProps = $props();

	const live = new LiveRota();
	$effect(() => {
		live.version = data.version;
	});
	onMount(() => live.start());
</script>

<AppShell area="team" who={{ rota: data.rota, role: data.role }}>{@render children()}</AppShell>
