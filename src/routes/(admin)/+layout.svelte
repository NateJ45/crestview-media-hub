<script lang="ts">
	import { onMount } from 'svelte';
	import AppShell from '#lib/components/AppShell.svelte';
	import AdminNav from './admin/AdminNav.svelte';
	import { LiveRota } from '#lib/live.svelte.js';
	import type { LayoutProps } from './$types';
	import './admin/admin.css';

	let { children, data }: LayoutProps = $props();

	// Every coordinator page follows the Sheet live: a change anywhere re-runs the loads.
	// Only the first version matters: after that the live connection keeps its own.
	// svelte-ignore state_referenced_locally
	const live = new LiveRota({ version: data.version });
	onMount(() => live.start());
</script>

<AppShell>
	<AdminNav status={live.status} />
	{@render children()}
</AppShell>
