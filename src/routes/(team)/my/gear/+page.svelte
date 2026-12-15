<script lang="ts">
	// The Gear page (a Team item, not an Academy tab): every item as a card, filtered by job and room, with the way to
	// the "Something's wrong" cards on top.
	import GearInventory from '#lib/components/gear/GearInventory.svelte';
	import KitOutStrip from '#lib/components/gear/KitOutStrip.svelte';
	import GearTabs from '#lib/components/gear/GearTabs.svelte';
	import { Button, PageHeader } from '#lib/components/ui/index.js';
	import { isKitJob } from '#lib/kit.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Gear · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	<PageHeader
		title="Gear"
		status="{data.items.length} {data.items.length === 1 ? 'item' : 'items'}"
		phoneMenu={data.av
			? [{ label: "Something's wrong", icon: 'alert', href: '/my/help' }]
			: undefined}
	>
		{#snippet actions()}
			{#if data.av}
				<Button data-tour="gear-wrong" href="/my/help" icon="alert" variant="secondary">
					Something's wrong
				</Button>
			{/if}
		{/snippet}
	</PageHeader>
	{#if data.av}<GearTabs current="/my/gear" />{/if}
	<KitOutStrip
		items={data.items.filter((i) => isKitJob(i.job))}
		loans={data.loans}
		today={data.today}
	/>
	<GearInventory
		items={data.items}
		faults={data.faults}
		photos={data.photos}
		due={data.due}
		today={data.today}
	/>
</div>
