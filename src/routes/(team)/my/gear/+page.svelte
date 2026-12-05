<script lang="ts">
	// The Gear page (a Team item, not an Academy tab): every item as a card, filtered by job and room, with the way to
	// the "Something's wrong" cards on top.
	import GearGrid from '#lib/components/gear/GearGrid.svelte';
	import KitOutStrip from '#lib/components/gear/KitOutStrip.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import { isKitJob } from '#lib/kit.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		status="{data.items.length} {data.items.length === 1 ? 'item' : 'items'}"
		lede="Everything in the booths, by room and job. Scan a sticker to jump to one."
	>
		{#snippet actions()}
			{#if data.av}
				<Button data-tour="gear-wrong" href="/my/help" icon="alert">Something's wrong</Button>
			{/if}
		{/snippet}
	</PageHeader>
	{#if data.av}<GearTabs current="/my/gear" />{/if}
	<KitOutStrip
		items={data.items.filter((i) => isKitJob(i.job))}
		loans={data.loans}
		today={data.today}
	/>
	<GearGrid items={data.items} faults={data.faults} photos={data.photos} />
</div>
