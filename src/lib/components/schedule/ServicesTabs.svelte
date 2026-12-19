<script lang="ts">
	// The tabs of the Services place (DESIGN.md "Main places"): Dates and People, from the one list
	// in `main-nav.ts`. Nothing for someone who may open only one of them.
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import { servicesTabs } from '#lib/main-nav.js';

	let { current }: { current: string } = $props();
	const items = $derived(servicesTabs(page.data.myRoles));
</script>

{#if items.length > 1}<Tabs label="Services" {items} {current} />{/if}
