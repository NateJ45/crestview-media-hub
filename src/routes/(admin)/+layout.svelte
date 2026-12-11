<script lang="ts">
	import { onMount, setContext } from 'svelte';
	import { page } from '$app/state';
	import AppShell from '#lib/components/AppShell.svelte';
	import TourHost from '#lib/components/tours/TourHost.svelte';
	import ContextMenu from '#lib/components/ui/ContextMenu.svelte';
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

	// Writing a guide gets its own calm screen: no sidebar, header or tab bar, just the
	// editor's slim bar (docs/DESIGN.md "Focused writing"). The guard above still runs.
	// The public page editor gets the same calm screen.
	const FOCUS = new Set(['/(admin)/admin/wiki/[id]', '/(admin)/admin/pages/[slug]']);
	const focus = $derived(FOCUS.has(page.route.id ?? ''));

	// A page on its way shows its title and a skeleton of its template after 100ms: ui/PageShell
	// in AppShell, templates in src/lib/nav-shell.ts (DESIGN.md "Page shell while a page loads").
</script>

<!-- Signed-in pages never go in search results. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

{#if focus}
	<!-- No top rail here, so sticky parts sit at the very top. -->
	<main id="main" class="focus-page" tabindex="-1" style:--rail-top="0px">
		{@render children()}
	</main>
	<TourHost />
	<ContextMenu />
{:else}
	<AppShell who={{ rota: data.rota, role: data.role, shared: data.shared }}>
		<div class="page-wrap adm-page">
			{@render children()}
		</div>
	</AppShell>
{/if}

<style>
	.focus-page {
		min-height: 100dvh;
		background: var(--page);
		outline: none;
	}
</style>
