<script lang="ts">
	// Every one-tap link page stays out of search results (the response also says so in a header).
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head><meta name="robots" content="noindex, nofollow" /></svelte:head>

{@render children()}
