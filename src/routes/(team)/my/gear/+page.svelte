<script lang="ts">
	// The Gear page (a Team item, not an Academy tab): every item as a card, filtered by job and room, with the way to
	// the "Something's wrong" cards on top.
	import GearGrid from '#lib/components/gear/GearGrid.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		status="{data.items.length} {data.items.length === 1 ? 'item' : 'items'}"
		lede="What we use, what each thing is for and how it is doing. Scan a sticker to jump straight to one."
	>
		{#snippet actions()}
			<Button data-tour="gear-wrong" href="/my/help" icon="alert">Something's wrong</Button>
		{/snippet}
	</PageHeader>
	<GearGrid items={data.items} faults={data.faults} />
</div>
