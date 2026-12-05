<script lang="ts">
	import { onMount, setContext } from 'svelte';
	import { navigating, page } from '$app/state';
	import AppShell from '#lib/components/AppShell.svelte';
	import TourHost from '#lib/components/tours/TourHost.svelte';
	import ContextMenu from '#lib/components/ui/ContextMenu.svelte';
	import Skeleton from '#lib/components/ui/Skeleton.svelte';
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

	// Pages whose load is slow show a Skeleton of their shape while it runs (after 300ms, so
	// a quick one never flashes it): a person's profile reads several tables at once.
	const SLOW: Record<string, 'profile' | 'dash'> = {
		'/(admin)/admin/people/[name]': 'profile',
		'/(admin)/admin/schedule': 'dash',
		'/(admin)/admin/training': 'dash',
		'/(admin)/admin/people': 'dash'
	};
	// Hopping from one person to the next keeps the page (and its list pane, ui/ListPane):
	// only arriving from somewhere else shows the stand-in.
	const slow = $derived(
		navigating.from?.route.id === navigating.to?.route.id
			? null
			: (SLOW[navigating.to?.route.id ?? ''] ?? null)
	);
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
			<Skeleton loading={!!slow} variant={slow ?? 'dash'} label="Loading the page">
				{@render children()}
			</Skeleton>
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
