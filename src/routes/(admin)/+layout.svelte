<script lang="ts">
	import { onMount, setContext } from 'svelte';
	import AppShell from '#lib/components/AppShell.svelte';
	import { LiveRota } from '#lib/live.svelte.js';
	import { ADMIN_LIVE } from './admin/live-context.js';
	import type { LayoutProps } from './$types';
	import './admin/admin.css';

	let { children, data }: LayoutProps = $props();

	// Every coordinator page follows the Sheet live: a change anywhere re-runs the loads.
	// Only the first version matters: after that the live connection keeps its own.
	// svelte-ignore state_referenced_locally
	const live = new LiveRota({ version: data.version, url: data.realtimeUrl });
	setContext(ADMIN_LIVE, live);
	onMount(() => live.start());
</script>

<!-- Signed-in pages never go in search results. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<AppShell area="team" who={{ rota: data.rota, role: data.role, shared: data.shared }}>
	<div class="page-wrap adm-page">
		{@render children()}
	</div>
</AppShell>
