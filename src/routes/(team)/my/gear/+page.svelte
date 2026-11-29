<script lang="ts">
	// The Academy's Gear view: every item as a card, filtered by job and room, with the way to
	// the "Something's wrong" cards on top.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import GearGrid from '#lib/components/gear/GearGrid.svelte';
	import { Button } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>Gear · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/gear"
		lede="What we use, what each thing is for and how it is doing. Scan a sticker to jump straight to one."
	>
		{#snippet actions()}
			<Button href="/my/help" icon="alert">Something's wrong</Button>
		{/snippet}
	</AcademyHeader>
	<GearGrid items={data.items} faults={data.faults} />
</div>
