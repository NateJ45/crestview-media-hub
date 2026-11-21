<script lang="ts">
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import HubNav from '#lib/components/HubNav.svelte';
	import Sidebar from '#lib/components/Sidebar.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<!-- Phones: navy header band on top, tab bar at the bottom.
     From 1024px: a dashboard with a navy sidebar and the page using the full width. -->
<div class="app">
	<div class="side-slot"><Sidebar /></div>
	<div class="col">
		<div class="band"><SiteHeader /></div>
		<main class="page">{@render children()}</main>
		<div class="tabs"><HubNav /></div>
	</div>
</div>

<style>
	.app {
		min-height: 100dvh;
	}
	.side-slot {
		display: none;
	}
	.col {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.band {
		background: var(--band);
	}
	.page {
		flex: 1;
	}
	.tabs {
		position: sticky;
		bottom: 0;
		z-index: 10;
	}
	@media (min-width: 1024px) {
		.app {
			display: grid;
			grid-template-columns: 264px minmax(0, 1fr);
		}
		.side-slot {
			display: block;
		}
		.band,
		.tabs {
			display: none;
		}
	}
</style>
