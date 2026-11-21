<script lang="ts">
	import SiteHeader from '#lib/components/SiteHeader.svelte';
	import HubNav from '#lib/components/HubNav.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div class="shell">
	<div class="band"><SiteHeader /></div>
	<div class="page">{@render children()}</div>
	<HubNav />
</div>

<style>
	.shell {
		min-height: 100dvh;
		display: flex;
		flex-direction: column;
	}
	.band {
		background: var(--band);
	}
	.page {
		flex: 1;
	}
</style>
